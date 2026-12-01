from pathlib import Path
from typing import List, Dict, Set, Optional, Tuple, Any
from .models import (
    RetrievedContextItem, ContextItemRelevance, SymbolRecord,
    DependencyItem, ConfigurationItem, FileNode
)
from .symbol_index import SymbolIndex
from .budget import ContextBudgetManager
from .security import WorkspaceSecurity

class VulnerabilityContextRetriever:

    @classmethod
    def retrieve_context_for_finding(
        cls,
        workspace_root: Path,
        nodes: List[FileNode],
        symbol_index: SymbolIndex,
        dependencies: List[DependencyItem],
        configurations: List[ConfigurationItem],
        finding: Dict[str, Any],
        budget_manager: Optional[ContextBudgetManager] = None
    ) -> Tuple[List[RetrievedContextItem], Any]:
        if budget_manager is None:
            budget_manager = ContextBudgetManager()

        target_path_raw = finding.get("file_path") or ""
        target_norm = target_path_raw.replace("\\", "/").strip("/")
        line_num = finding.get("line_number") or 1
        rule_id = (finding.get("rule_id") or "").lower()
        title = (finding.get("title") or "").lower()
        cwe = (finding.get("cwe") or "").lower()
        cve = (finding.get("cve") or "").lower()

        candidate_items: List[RetrievedContextItem] = []
        node_by_path: Dict[str, FileNode] = {n.relative_path: n for n in nodes}

        # 1. Target Vulnerability File
        target_node = cls._resolve_target_node(target_norm, nodes)
        containing_sym_name: Optional[str] = None

        if target_node:
            target_file_path = workspace_root / target_node.relative_path
            content = WorkspaceSecurity.safe_read_text(target_file_path)

            containing_sym = symbol_index.find_containing_symbol(target_node.relative_path, line_num)
            containing_sym_name = containing_sym.name if containing_sym else None
            syms_in_file = [s.name for s in symbol_index.find_by_file(target_node.relative_path)]

            candidate_items.append(RetrievedContextItem(
                file_path=target_node.relative_path,
                relevance=ContextItemRelevance.DIRECT_VULNERABILITY,
                score=1.0,
                reason="Directly affected source file containing the reported vulnerability",
                excerpt_type="COMPLETE_SOURCE",
                content=content,
                start_line=containing_sym.start_line if containing_sym else 1,
                end_line=containing_sym.end_line if containing_sym else (target_node.line_count or 100),
                containing_symbol=containing_sym_name,
                symbols_present=syms_in_file
            ))

        # 2. Cross-File Referenced Files (Imports & Method Callers/Callees)
        if target_node:
            related_file_tuples = symbol_index.get_related_files_for_file(target_node.relative_path)
            for rel_file, reason, conf in related_file_tuples[:5]:
                if rel_file in node_by_path:
                    rf_node = node_by_path[rel_file]
                    rf_path = workspace_root / rel_file
                    rf_content = WorkspaceSecurity.safe_read_text(rf_path)
                    rf_syms = [s.name for s in symbol_index.find_by_file(rel_file)]

                    # If related file is a test file, classify as RELATED_TEST
                    if rf_node.category.value == "test" or "test" in reason.lower():
                        relevance = ContextItemRelevance.RELATED_TEST
                        score = 0.80 * conf
                    else:
                        relevance = ContextItemRelevance.CROSS_FILE_REFERENCE
                        score = 0.85 * conf

                    candidate_items.append(RetrievedContextItem(
                        file_path=rel_file,
                        relevance=relevance,
                        score=score,
                        reason=reason,
                        excerpt_type="COMPLETE_SOURCE",
                        content=rf_content,
                        start_line=1,
                        end_line=rf_node.line_count or 100,
                        symbols_present=rf_syms
                    ))

        # 3. Related Tests
        if target_node:
            target_stem = Path(target_node.relative_path).stem.lower().replace("_", "")
            for node in nodes:
                if node.category.value == "test" and node.relative_path != target_node.relative_path:
                    node_stem = Path(node.relative_path).stem.lower().replace("_", "")
                    if target_stem in node_stem or node_stem.replace("test", "") == target_stem:
                        t_path = workspace_root / node.relative_path
                        t_content = WorkspaceSecurity.safe_read_text(t_path)
                        t_syms = [s.name for s in symbol_index.find_by_file(node.relative_path)]

                        candidate_items.append(RetrievedContextItem(
                            file_path=node.relative_path,
                            relevance=ContextItemRelevance.RELATED_TEST,
                            score=0.80,
                            reason=f"Unit/Integration test suite targeting {Path(target_node.relative_path).name}",
                            excerpt_type="COMPLETE_SOURCE",
                            content=t_content,
                            symbols_present=t_syms
                        ))

        # 4. Relevant Configuration
        is_sql = "sql" in rule_id or "sql" in title or "cwe-89" in cwe
        is_auth_sec = "auth" in rule_id or "sec" in rule_id or "token" in rule_id or "cwe-79" in cwe or "xss" in rule_id

        for cfg in configurations:
            cfg_score = 0.0
            cfg_reason = ""
            if is_sql and ("application" in cfg.file_path.lower() or "db" in cfg.file_path.lower() or "datasource" in cfg.file_path.lower()):
                cfg_score = 0.65
                cfg_reason = "Application database and datasource configuration relevant to SQL vulnerability"
            elif is_auth_sec and cfg.is_security_related:
                cfg_score = 0.70
                cfg_reason = "Security configuration declaring authentication, CORS, or access rules"
            elif cfg.is_security_related:
                cfg_score = 0.60
                cfg_reason = "Security-related project configuration"

            if cfg_score > 0:
                c_path = workspace_root / cfg.file_path
                c_content = WorkspaceSecurity.safe_read_text(c_path)
                candidate_items.append(RetrievedContextItem(
                    file_path=cfg.file_path,
                    relevance=ContextItemRelevance.RELEVANT_CONFIG,
                    score=cfg_score,
                    reason=cfg_reason,
                    excerpt_type="COMPLETE_SOURCE",
                    content=c_content
                ))

        # 5. Dependency Manifests
        if cve or "trivy" in rule_id or "dependency" in rule_id:
            for dep in dependencies[:3]:
                m_path = dep.manifest_file
                if m_path in node_by_path:
                    mf_path = workspace_root / m_path
                    mf_content = WorkspaceSecurity.safe_read_text(mf_path)
                    candidate_items.append(RetrievedContextItem(
                        file_path=m_path,
                        relevance=ContextItemRelevance.DEPENDENCY_MANIFEST,
                        score=0.50,
                        reason=f"Dependency manifest declaring libraries relevant to vulnerability: {dep.name}",
                        excerpt_type="COMPLETE_SOURCE",
                        content=mf_content
                    ))

        # Assemble and bound via Budget Manager
        final_items, budget_report = budget_manager.assemble_context(candidate_items)
        return final_items, budget_report

    @classmethod
    def _resolve_target_node(cls, target_norm: str, nodes: List[FileNode]) -> Optional[FileNode]:
        for n in nodes:
            if n.relative_path.lower() == target_norm.lower():
                return n

        # Try basename matching if full relative path differs by leading directories
        target_name = Path(target_norm).name.lower()
        candidates = [n for n in nodes if n.file_name.lower() == target_name]
        if len(candidates) == 1:
            return candidates[0]
        elif len(candidates) > 1:
            # Pick best match by path overlap
            candidates.sort(
                key=lambda n: len(set(n.relative_path.lower().split("/")).intersection(set(target_norm.lower().split("/")))),
                reverse=True
            )
            return candidates[0]

        return None
