import logging
from pathlib import Path
from typing import Dict, List, Optional, Any, Tuple
from .models import (
    ProjectOverview, FileNode, SymbolRecord, DependencyItem,
    ConfigurationItem, RetrievedContextItem, ContextBudgetReport
)
from .security import WorkspaceSecurity, SecurityError
from .tree_indexer import TreeIndexer
from .dependencies import ManifestAnalyzer
from .config_analyzer import ConfigurationAnalyzer
from .detector import ProjectDetector
from .source_analyzer import SourceCodeAnalyzer
from .symbol_index import SymbolIndex
from .budget import ContextBudgetManager
from .retrieval import VulnerabilityContextRetriever
from .snapshot import RepositorySnapshot

logger = logging.getLogger(__name__)

class RepositoryContextEngine:
    """
    Central facade for the JQube R-Agent Repository Context Engine.
    Provides structured repository inspection, multi-language AST/symbol analysis,
    cross-file relationship tracking, and vulnerability-centered context retrieval.
    """

    _cache: Dict[str, RepositorySnapshot] = {}

    @classmethod
    def index_repository(
        cls,
        workspace_path: str,
        force_reindex: bool = False,
        commit_sha: Optional[str] = None,
        repository_id: Optional[str] = None
    ) -> RepositorySnapshot:
        workspace_root = WorkspaceSecurity.validate_workspace_root(workspace_path)
        cache_key = str(workspace_root).replace("\\", "/").lower()

        existing = cls._cache.get(cache_key)
        if existing and not force_reindex and not existing.is_stale(commit_sha):
            logger.debug(f"Serving repository context from cache for {workspace_path}")
            return existing

        logger.info(f"Indexing repository at {workspace_path} (commit: {commit_sha or 'HEAD'})...")
        snapshot = RepositorySnapshot(
            workspace_path=workspace_root,
            commit_sha=commit_sha,
            repository_id=repository_id
        )

        # 1. File Tree Indexing
        indexer = TreeIndexer(workspace_root)
        nodes, stats = indexer.index()
        snapshot.nodes = nodes
        snapshot.stats = stats

        # 2. Dependency Manifest Analysis
        dependencies: List[DependencyItem] = []
        for manifest_rel in stats.get("manifest_files", []):
            mf_path = workspace_root / manifest_rel
            deps = ManifestAnalyzer.analyze_manifest(mf_path, manifest_rel)
            dependencies.extend(deps)
        snapshot.dependencies = dependencies

        # 3. Configuration Analysis
        configurations: List[ConfigurationItem] = []
        for node in nodes:
            if node.category.value == "configuration":
                cfg_path = workspace_root / node.relative_path
                cfg_item = ConfigurationAnalyzer.analyze_config_file(cfg_path, node.relative_path)
                if cfg_item:
                    configurations.append(cfg_item)
        snapshot.configurations = configurations

        # 4. Project Overview & Multi-Signal Detection
        overview = ProjectDetector.detect(workspace_root, nodes, dependencies)
        overview.repository_id = repository_id
        overview.commit_sha = snapshot.commit_sha
        overview.directories_count = stats.get("directories_count", 0)
        overview.manifest_files = stats.get("manifest_files", [])
        overview.test_directories = stats.get("test_directories", [])
        snapshot.overview = overview

        # 5. Source Code AST & Structural Analysis
        all_symbols: List[SymbolRecord] = []
        source_paths: List[str] = []

        for node in nodes:
            if node.category.value in {"source", "test"}:
                source_paths.append(node.relative_path)
                src_path = workspace_root / node.relative_path
                syms = SourceCodeAnalyzer.analyze_source_file(src_path, node.relative_path, node.language)
                all_symbols.extend(syms)

        # 6. Symbol Index & Cross-File Relationships
        snapshot.symbol_index.add_symbols(all_symbols)
        snapshot.symbol_index.build_cross_file_relationships(source_paths)

        # 7. Phase 2: Repository Knowledge Graph Construction
        from .knowledge_graph import RepositoryKnowledgeGraph
        from .fingerprint import RepositoryFingerprintEngine
        knowledge_graph = RepositoryKnowledgeGraph.build_from_snapshot(snapshot)
        snapshot.knowledge_graph = knowledge_graph

        # 8. Phase 2: Structured Repository Fingerprint Generation
        fingerprint = RepositoryFingerprintEngine.generate_fingerprint(snapshot)
        snapshot.fingerprint = fingerprint

        cls._cache[cache_key] = snapshot
        logger.info(
            f"Repository indexing complete for {workspace_path}: "
            f"{len(nodes)} files, {len(all_symbols)} symbols, {len(snapshot.symbol_index.cross_file_relations)} relations, "
            f"{len(knowledge_graph.nodes)} knowledge graph nodes, fingerprint={fingerprint.fingerprint_hash[:10]}."
        )
        return snapshot

    @classmethod
    def inspect_repository(cls, workspace_path: str) -> ProjectOverview:
        snapshot = cls.index_repository(workspace_path)
        return snapshot.overview

    @classmethod
    def get_overview(cls, workspace_path: str) -> ProjectOverview:
        return cls.inspect_repository(workspace_path)

    @classmethod
    def get_fingerprint(cls, workspace_path: str, commit_sha: Optional[str] = None) -> Any:
        snapshot = cls.index_repository(workspace_path, commit_sha=commit_sha)
        return snapshot.fingerprint

    @classmethod
    def get_knowledge_graph(cls, workspace_path: str) -> Any:
        snapshot = cls.index_repository(workspace_path)
        return snapshot.knowledge_graph

    @classmethod
    def get_root_cause_path(cls, workspace_path: str, file_path: str, line_number: Optional[int] = None) -> Dict[str, Any]:
        snapshot = cls.index_repository(workspace_path)
        if snapshot.knowledge_graph:
            return snapshot.knowledge_graph.get_root_cause_path(file_path, line_number)
        return {"target_file": file_path, "has_auth_protection": False, "has_db_interaction": False, "has_test_coverage": False}


    @classmethod
    def get_file_context(
        cls,
        workspace_path: str,
        file_path: str,
        start_line: Optional[int] = None,
        end_line: Optional[int] = None
    ) -> Dict[str, Any]:
        workspace_root = WorkspaceSecurity.validate_workspace_root(workspace_path)
        target_path = WorkspaceSecurity.validate_relative_path(workspace_root, file_path)

        if not target_path.exists() or not target_path.is_file():
            raise FileNotFoundError(f"File not found in workspace: {file_path}")

        snapshot = cls.index_repository(workspace_path)
        content = WorkspaceSecurity.safe_read_text(target_path)
        if content is None:
            return {
                "file_path": file_path,
                "is_binary_or_secret": True,
                "content": None,
                "symbols": []
            }

        lines = content.splitlines()
        total_lines = len(lines)

        s_line = max(1, start_line or 1)
        e_line = min(total_lines, end_line or total_lines)

        sliced_content = "\n".join(lines[s_line - 1 : e_line])
        symbols = snapshot.symbol_index.find_by_file(file_path.replace("\\", "/"))

        related = snapshot.symbol_index.get_related_files_for_file(file_path.replace("\\", "/"))

        return {
            "file_path": file_path.replace("\\", "/"),
            "start_line": s_line,
            "end_line": e_line,
            "total_lines": total_lines,
            "content": sliced_content,
            "symbols": [s.model_dump() for s in symbols],
            "related_files": [{"path": r[0], "reason": r[1], "confidence": r[2]} for r in related]
        }

    @classmethod
    def get_symbol_context(cls, workspace_path: str, symbol_name: str) -> List[SymbolRecord]:
        snapshot = cls.index_repository(workspace_path)
        return snapshot.symbol_index.find_by_name(symbol_name)

    @classmethod
    def get_vulnerability_context(
        cls,
        workspace_path: str,
        finding: Dict[str, Any],
        budget_config: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        snapshot = cls.index_repository(
            workspace_path,
            commit_sha=finding.get("commit_sha"),
            repository_id=finding.get("repository_id")
        )

        b_cfg = budget_config or {}
        budget_mgr = ContextBudgetManager(
            max_tokens=b_cfg.get("max_tokens", 8000),
            max_files=b_cfg.get("max_files", 10),
            max_lines_per_file=b_cfg.get("max_lines_per_file", 200)
        )

        workspace_root = snapshot.workspace_path
        items, report = VulnerabilityContextRetriever.retrieve_context_for_finding(
            workspace_root=workspace_root,
            nodes=snapshot.nodes,
            symbol_index=snapshot.symbol_index,
            dependencies=snapshot.dependencies,
            configurations=snapshot.configurations,
            finding=finding,
            budget_manager=budget_mgr
        )

        # Identify direct containing symbol and file for the response
        target_norm = (finding.get("file_path") or "").replace("\\", "/").strip("/")
        containing_sym = snapshot.symbol_index.find_containing_symbol(
            target_norm,
            finding.get("line_number") or 1
        )

        # Root cause path from knowledge graph
        root_cause_path = {}
        if snapshot.knowledge_graph:
            root_cause_path = snapshot.knowledge_graph.get_root_cause_path(
                target_norm,
                finding.get("line_number")
            )

        # Context traceability metadata
        traceability = {
            "files_considered": len(items) + report.files_omitted,
            "files_retrieved": len(items),
            "files_excluded": report.files_omitted,
            "omitted_files": report.omitted_files,
            "retrieval_reasons": {item.file_path: item.reason for item in items},
            "context_token_estimate": report.total_estimated_tokens,
            "snapshot_id": f"{snapshot.repository_id or 'repo'}@{snapshot.commit_sha or 'HEAD'}",
            "context_generation_version": "2.0.0"
        }

        return {
            "repository": snapshot.overview.model_dump() if snapshot.overview else {},
            "fingerprint": snapshot.fingerprint.model_dump() if snapshot.fingerprint else {},
            "rootCausePath": root_cause_path,
            "traceability": traceability,
            "findingContext": {
                "affectedFile": target_norm,
                "affectedLines": {
                    "start": finding.get("line_number") or 1,
                    "end": (finding.get("line_number") or 1) + 10
                },
                "containingSymbol": containing_sym.name if containing_sym else None,
                "containingSymbolId": containing_sym.symbol_id if containing_sym else None,
            },
            "retrievedItems": [item.model_dump() for item in items],
            "dependencies": [d.model_dump() for d in snapshot.dependencies[:20]],
            "configurations": [c.model_dump() for c in snapshot.configurations[:10]],
            "contextBudget": report.model_dump(),
            "integrity": {
                "schemaVersion": snapshot.schema_version,
                "indexedAt": snapshot.indexed_at,
                "commitSha": snapshot.commit_sha,
                "status": snapshot.status
            }
        }

    @classmethod
    def invalidate_cache(cls, workspace_path: str) -> bool:
        try:
            workspace_root = WorkspaceSecurity.validate_workspace_root(workspace_path)
            cache_key = str(workspace_root).replace("\\", "/").lower()
            if cache_key in cls._cache:
                del cls._cache[cache_key]
                logger.info(f"Invalidated context cache for {workspace_path}")
                return True
            return False
        except Exception:
            return False
