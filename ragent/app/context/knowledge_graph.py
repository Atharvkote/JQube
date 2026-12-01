import re
import logging
from pathlib import Path
from typing import List, Dict, Set, Optional, Any, Tuple
from .models import (
    GraphNode, GraphEdge, GraphNodeType, GraphEdgeType,
    SymbolRecord, SymbolType, FileNode, FileCategory
)
from .snapshot import RepositorySnapshot

logger = logging.getLogger("ragent.context.knowledge_graph")

class RepositoryKnowledgeGraph:
    """
    In-memory directed knowledge graph representing syntactic, semantic,
    and architectural relationships between repository components.
    Connects files, classes, methods, endpoints, database queries,
    auth controls, configuration properties, and tests.
    """

    def __init__(self):
        self.nodes: Dict[str, GraphNode] = {}
        self.edges: List[GraphEdge] = []
        self.adj_list: Dict[str, List[GraphEdge]] = {}
        self.rev_adj_list: Dict[str, List[GraphEdge]] = {}
        self.nodes_by_file: Dict[str, List[str]] = {}
        self.endpoints: List[str] = []
        self.db_queries: List[str] = []
        self.auth_controls: List[str] = []
        self.tests: List[str] = []

    def add_node(self, node: GraphNode):
        self.nodes[node.node_id] = node
        self.nodes_by_file.setdefault(node.file_path, []).append(node.node_id)
        if node.node_type == GraphNodeType.ENDPOINT:
            self.endpoints.append(node.node_id)
        elif node.node_type == GraphNodeType.DATABASE_QUERY:
            self.db_queries.append(node.node_id)
        elif node.node_type == GraphNodeType.AUTH_CONTROL:
            self.auth_controls.append(node.node_id)
        elif node.node_type == GraphNodeType.TEST:
            self.tests.append(node.node_id)

    def add_edge(self, edge: GraphEdge):
        self.edges.append(edge)
        self.adj_list.setdefault(edge.source_id, []).append(edge)
        self.rev_adj_list.setdefault(edge.target_id, []).append(edge)

    @classmethod
    def build_from_snapshot(cls, snapshot: RepositorySnapshot) -> "RepositoryKnowledgeGraph":
        graph = cls()
        workspace_root = snapshot.workspace_path

        # 1. File Nodes
        for node in snapshot.nodes:
            fn_id = f"file::{node.relative_path}"
            is_test = node.category == FileCategory.TEST
            graph.add_node(GraphNode(
                node_id=fn_id,
                name=node.file_name,
                node_type=GraphNodeType.TEST if is_test else GraphNodeType.FILE,
                file_path=node.relative_path,
                metadata={
                    "category": node.category.value,
                    "language": node.language,
                    "size_bytes": node.size_bytes
                }
            ))

        # 2. Symbols from SymbolIndex
        for sym_id, sym in snapshot.symbol_index.symbols_by_id.items():
            nt = GraphNodeType.METHOD if sym.symbol_type == SymbolType.METHOD else (
                GraphNodeType.FUNCTION if sym.symbol_type == SymbolType.FUNCTION else GraphNodeType.CLASS
            )
            is_test_sym = "test" in sym.name.lower() or "test" in sym.file_path.lower()
            if is_test_sym and nt in (GraphNodeType.METHOD, GraphNodeType.FUNCTION):
                nt = GraphNodeType.TEST

            sym_node_id = f"sym::{sym_id}"
            graph.add_node(GraphNode(
                node_id=sym_node_id,
                name=sym.name,
                node_type=nt,
                file_path=sym.file_path,
                line_number=sym.start_line,
                metadata={
                    "annotations": sym.annotations,
                    "modifiers": sym.modifiers,
                    "parent_symbol": sym.parent_symbol
                }
            ))

            # Edge: File CONTAINS Symbol
            graph.add_edge(GraphEdge(
                source_id=f"file::{sym.file_path}",
                target_id=sym_node_id,
                edge_type=GraphEdgeType.IMPORTS,
                metadata={"relation": "contains_symbol"}
            ))

            # Inspect Annotations for Endpoints and Auth
            for ann in sym.annotations:
                ann_lower = ann.lower()
                # Endpoint Annotations: Spring Boot / Jakarta / Python
                if any(k in ann_lower for k in ("mapping", "get", "post", "put", "delete", "patch", "route")):
                    ep_id = f"endpoint::{sym.file_path}::{sym.name}"
                    graph.add_node(GraphNode(
                        node_id=ep_id,
                        name=f"{ann} {sym.name}",
                        node_type=GraphNodeType.ENDPOINT,
                        file_path=sym.file_path,
                        line_number=sym.start_line,
                        metadata={"handler": sym.name, "annotation": ann}
                    ))
                    graph.add_edge(GraphEdge(
                        source_id=sym_node_id,
                        target_id=ep_id,
                        edge_type=GraphEdgeType.DEFINES_ENDPOINT
                    ))

                # Auth Annotations: PreAuthorize, Secured, RolesAllowed
                if any(k in ann_lower for k in ("authorize", "secured", "rolesallowed", "permitall", "authenticated")):
                    auth_id = f"auth::{sym.file_path}::{sym.name}"
                    graph.add_node(GraphNode(
                        node_id=auth_id,
                        name=ann,
                        node_type=GraphNodeType.AUTH_CONTROL,
                        file_path=sym.file_path,
                        line_number=sym.start_line,
                        metadata={"rule": ann}
                    ))
                    graph.add_edge(GraphEdge(
                        source_id=auth_id,
                        target_id=sym_node_id,
                        edge_type=GraphEdgeType.AUTHORIZES
                    ))

            # Database Query references: JPA @Query or repository methods
            for ref in sym.extracted_references:
                ref_lower = ref.lower()
                if any(q in ref_lower for q in ("select", "findby", "deleteby", "save", "query", "execute", "cursor")):
                    db_id = f"db::{sym.file_path}::{sym.name}::{ref}"
                    graph.add_node(GraphNode(
                        node_id=db_id,
                        name=ref,
                        node_type=GraphNodeType.DATABASE_QUERY,
                        file_path=sym.file_path,
                        line_number=sym.start_line,
                        metadata={"operation": ref}
                    ))
                    graph.add_edge(GraphEdge(
                        source_id=sym_node_id,
                        target_id=db_id,
                        edge_type=GraphEdgeType.QUERIES_DB
                    ))

        # 3. Cross-file relations from SymbolIndex (Imports, Calls, Tests)
        for rel in snapshot.symbol_index.cross_file_relations:
            src_file_id = f"file::{rel.source_file}"
            tgt_file_id = f"file::{rel.target_file}"
            if src_file_id in graph.nodes and tgt_file_id in graph.nodes:
                edge_type = GraphEdgeType.IMPORTS
                if rel.relation_type.value == "METHOD_CALL":
                    edge_type = GraphEdgeType.CALLS
                elif rel.relation_type.value == "TEST_RELATION":
                    edge_type = GraphEdgeType.TESTS

                graph.add_edge(GraphEdge(
                    source_id=src_file_id,
                    target_id=tgt_file_id,
                    edge_type=edge_type,
                    weight=rel.confidence,
                    metadata={"reason": rel.reason, "symbol": rel.symbol_name}
                ))

        # 4. Configuration nodes and connections
        for cfg in snapshot.configurations:
            cfg_id = f"config::{cfg.file_path}"
            graph.add_node(GraphNode(
                node_id=cfg_id,
                name=Path(cfg.file_path).name,
                node_type=GraphNodeType.CONFIG,
                file_path=cfg.file_path,
                metadata={
                    "format": cfg.format,
                    "is_security_related": cfg.is_security_related,
                    "keys": cfg.declared_keys[:20]
                }
            ))

        logger.info(
            f"Knowledge Graph built: {len(graph.nodes)} nodes ({len(graph.endpoints)} endpoints, "
            f"{len(graph.db_queries)} db queries, {len(graph.auth_controls)} auth controls, "
            f"{len(graph.tests)} tests), {len(graph.edges)} edges."
        )
        return graph

    def get_root_cause_path(self, target_file: str, line_number: Optional[int] = None) -> Dict[str, Any]:
        """
        Follows connections from a target file and line to identify:
        - Containing symbol and method
        - Connected endpoint definitions
        - Database query sinks
        - Associated authorization controls
        - Related test files
        """
        norm_file = target_file.replace("\\", "/").strip("/")
        matching_nodes = self.nodes_by_file.get(norm_file, [])

        containing_symbol: Optional[GraphNode] = None
        if line_number:
            sym_candidates = [
                self.nodes[nid] for nid in matching_nodes
                if nid.startswith("sym::") and self.nodes[nid].line_number is not None
            ]
            sym_candidates.sort(key=lambda n: abs(n.line_number - line_number))
            if sym_candidates:
                containing_symbol = sym_candidates[0]

        connected_endpoints = []
        connected_db_queries = []
        connected_auth = []
        connected_tests = []

        # Outgoing and incoming edges for all nodes in this file
        for nid in matching_nodes:
            for edge in self.adj_list.get(nid, []):
                tgt = self.nodes.get(edge.target_id)
                if not tgt:
                    continue
                if tgt.node_type == GraphNodeType.ENDPOINT:
                    connected_endpoints.append(tgt.name)
                elif tgt.node_type == GraphNodeType.DATABASE_QUERY:
                    connected_db_queries.append(tgt.name)
                elif tgt.node_type == GraphNodeType.TEST:
                    connected_tests.append(tgt.file_path)

            for edge in self.rev_adj_list.get(nid, []):
                src = self.nodes.get(edge.source_id)
                if not src:
                    continue
                if src.node_type == GraphNodeType.AUTH_CONTROL:
                    connected_auth.append(src.name)
                elif src.node_type == GraphNodeType.TEST:
                    connected_tests.append(src.file_path)

        # Cross-file tests targeting this file
        file_node_id = f"file::{norm_file}"
        for edge in self.rev_adj_list.get(file_node_id, []):
            if edge.edge_type == GraphEdgeType.TESTS:
                src_node = self.nodes.get(edge.source_id)
                if src_node and src_node.file_path not in connected_tests:
                    connected_tests.append(src_node.file_path)

        return {
            "target_file": norm_file,
            "containing_symbol": containing_symbol.name if containing_symbol else None,
            "containing_symbol_type": containing_symbol.node_type.value if containing_symbol else None,
            "endpoints": sorted(list(set(connected_endpoints))),
            "database_queries": sorted(list(set(connected_db_queries))),
            "authorization_controls": sorted(list(set(connected_auth))),
            "related_tests": sorted(list(set(connected_tests))),
            "has_auth_protection": len(connected_auth) > 0,
            "has_db_interaction": len(connected_db_queries) > 0,
            "has_test_coverage": len(connected_tests) > 0
        }

    def get_connected_subgraph(self, file_path: str, max_depth: int = 2) -> Dict[str, Any]:
        """
        Extracts a localized neighborhood subgraph around a file for context retrieval.
        """
        norm_file = file_path.replace("\\", "/").strip("/")
        root_nodes = self.nodes_by_file.get(norm_file, [])
        visited_nodes: Set[str] = set(root_nodes)
        visited_edges: List[Dict[str, Any]] = []

        frontier = list(root_nodes)
        depth = 0

        while frontier and depth < max_depth:
            next_frontier = []
            for nid in frontier:
                # Outgoing
                for edge in self.adj_list.get(nid, []):
                    visited_edges.append({
                        "source": edge.source_id,
                        "target": edge.target_id,
                        "type": edge.edge_type.value,
                        "weight": edge.weight
                    })
                    if edge.target_id not in visited_nodes:
                        visited_nodes.add(edge.target_id)
                        next_frontier.append(edge.target_id)
                # Incoming
                for edge in self.rev_adj_list.get(nid, []):
                    visited_edges.append({
                        "source": edge.source_id,
                        "target": edge.target_id,
                        "type": edge.edge_type.value,
                        "weight": edge.weight
                    })
                    if edge.source_id not in visited_nodes:
                        visited_nodes.add(edge.source_id)
                        next_frontier.append(edge.source_id)
            frontier = next_frontier
            depth += 1

        subgraph_nodes = [
            {
                "id": nid,
                "name": self.nodes[nid].name,
                "type": self.nodes[nid].node_type.value,
                "file": self.nodes[nid].file_path,
                "line": self.nodes[nid].line_number
            }
            for nid in visited_nodes if nid in self.nodes
        ]

        return {
            "root_file": norm_file,
            "node_count": len(subgraph_nodes),
            "edge_count": len(visited_edges),
            "nodes": subgraph_nodes,
            "edges": visited_edges
        }

    def to_dict(self) -> Dict[str, Any]:
        return {
            "total_nodes": len(self.nodes),
            "total_edges": len(self.edges),
            "endpoints_count": len(self.endpoints),
            "db_queries_count": len(self.db_queries),
            "auth_controls_count": len(self.auth_controls),
            "tests_count": len(self.tests),
            "files_covered": len(self.nodes_by_file)
        }
