from pathlib import Path
from typing import List, Dict, Set, Optional, Tuple
from .models import SymbolRecord, CrossFileRelation, RelationType, SymbolType

class SymbolIndex:

    def __init__(self):
        self.symbols_by_id: Dict[str, SymbolRecord] = {}
        self.symbols_by_name: Dict[str, List[SymbolRecord]] = {}
        self.symbols_by_file: Dict[str, List[SymbolRecord]] = {}
        self.cross_file_relations: List[CrossFileRelation] = []

    def add_symbols(self, symbols: List[SymbolRecord]):
        for sym in symbols:
            self.symbols_by_id[sym.symbol_id] = sym
            self.symbols_by_name.setdefault(sym.name, []).append(sym)
            self.symbols_by_file.setdefault(sym.file_path, []).append(sym)

    def find_by_name(self, name: str) -> List[SymbolRecord]:
        return self.symbols_by_name.get(name, [])

    def find_by_id(self, symbol_id: str) -> Optional[SymbolRecord]:
        return self.symbols_by_id.get(symbol_id)

    def find_by_file(self, file_path: str) -> List[SymbolRecord]:
        return self.symbols_by_file.get(file_path, [])

    def find_containing_symbol(self, file_path: str, line_number: int) -> Optional[SymbolRecord]:
        candidates = self.symbols_by_file.get(file_path, [])
        matching = [
            s for s in candidates
            if s.start_line <= line_number <= s.end_line
        ]
        if not matching:
            return None
        # Sort by narrowest range (methods before enclosing classes)
        matching.sort(key=lambda s: (s.end_line - s.start_line))
        return matching[0]

    def build_cross_file_relationships(self, workspace_files: List[str]):
        """
        Build cross-file relationships between indexed symbols and files:
        1. Explicit imports matching other files / symbols.
        2. Method/function calls matching known symbols in other files.
        3. Test relationships (e.g. FooTest -> Foo).
        """
        self.cross_file_relations.clear()
        file_set = set(workspace_files)
        basename_to_file: Dict[str, str] = {
            Path(f).stem.lower(): f for f in workspace_files
        }

        # 1. Imports
        for file_path, sym_list in self.symbols_by_file.items():
            if not sym_list:
                continue
            # File-level imports are stored on symbols
            imports = set()
            for s in sym_list:
                imports.update(s.imported_dependencies)

            for imp in imports:
                # E.g. "net.jqube.service.UserService" or "./components/UserList" or "User"
                imp_parts = imp.replace("/", ".").split(".")
                last_token = imp_parts[-1].lower()

                if last_token in basename_to_file:
                    target_file = basename_to_file[last_token]
                    if target_file != file_path:
                        self.cross_file_relations.append(CrossFileRelation(
                            source_file=file_path,
                            target_file=target_file,
                            relation_type=RelationType.EXPLICIT_IMPORT,
                            symbol_name=imp_parts[-1],
                            confidence=1.0,
                            reason=f"Explicit import of {imp_parts[-1]} from {target_file}"
                        ))

        # 2. Method / Function Calls across files
        for file_path, sym_list in self.symbols_by_file.items():
            for s in sym_list:
                for call_name in s.extracted_references:
                    target_symbols = self.symbols_by_name.get(call_name, [])
                    for ts in target_symbols:
                        if ts.file_path != file_path:
                            self.cross_file_relations.append(CrossFileRelation(
                                source_file=file_path,
                                target_file=ts.file_path,
                                relation_type=RelationType.METHOD_CALL,
                                symbol_name=call_name,
                                confidence=0.85,
                                reason=f"Symbol '{s.name}' calls '{call_name}' declared in {ts.file_path}"
                            ))

        # 3. Test Relations
        for file_path in workspace_files:
            file_stem = Path(file_path).stem
            stem_lower = file_stem.lower()
            if stem_lower.endswith("test") or stem_lower.startswith("test_"):
                # E.g. UserServiceTest -> UserService
                target_stem = stem_lower.replace("test_", "").replace("test", "").replace("_", "")
                for other_file in workspace_files:
                    if other_file != file_path:
                        other_stem = Path(other_file).stem.lower().replace("_", "")
                        if other_stem == target_stem and target_stem:
                            self.cross_file_relations.append(CrossFileRelation(
                                source_file=file_path,
                                target_file=other_file,
                                relation_type=RelationType.TEST_RELATION,
                                symbol_name=Path(other_file).stem,
                                confidence=0.95,
                                reason=f"Test file {file_path} targets component in {other_file}"
                            ))

    def get_related_files_for_file(self, file_path: str) -> List[Tuple[str, str, float]]:
        """Returns list of (target_file, reason, confidence) related to file_path."""
        results = []
        seen = set()

        for rel in self.cross_file_relations:
            if rel.source_file == file_path and rel.target_file not in seen:
                seen.add(rel.target_file)
                results.append((rel.target_file, rel.reason, rel.confidence))
            elif rel.target_file == file_path and rel.source_file not in seen:
                seen.add(rel.source_file)
                results.append((rel.source_file, f"Referenced by {rel.source_file}: {rel.reason}", rel.confidence))

        results.sort(key=lambda x: x[2], reverse=True)
        return results
