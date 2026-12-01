import ast
import re
from pathlib import Path
from typing import List, Dict, Set, Optional, Tuple, Any
from .models import SymbolRecord, SymbolType

class SourceCodeAnalyzer:

    @classmethod
    def analyze_source_file(cls, file_path: Path, relative_path: str, language: Optional[str] = None) -> List[SymbolRecord]:
        if not file_path.is_file():
            return []

        try:
            with open(file_path, "r", encoding="utf-8", errors="replace") as f:
                content = f.read()
        except Exception:
            return []

        lang = (language or "").lower()
        ext = file_path.suffix.lower()

        try:
            if lang == "python" or ext in {".py", ".pyw"}:
                return cls._analyze_python(content, relative_path)
            elif lang == "java" or ext == ".java":
                return cls._analyze_java(content, relative_path)
            elif lang in {"typescript", "javascript"} or ext in {".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"}:
                return cls._analyze_js_ts(content, relative_path)
            elif lang == "go" or ext == ".go":
                return cls._analyze_go(content, relative_path)
            elif lang in {"c#", "csharp"} or ext == ".cs":
                return cls._analyze_csharp(content, relative_path)
            elif lang == "php" or ext in {".php", ".phtml"}:
                return cls._analyze_php(content, relative_path)
            elif lang == "ruby" or ext in {".rb", ".rake"}:
                return cls._analyze_ruby(content, relative_path)
            elif lang == "kotlin" or ext in {".kt", ".kts"}:
                return cls._analyze_kotlin(content, relative_path)
            elif lang == "shell" or ext in {".sh", ".bash"}:
                return cls._analyze_shell(content, relative_path)
            elif ext in {".tf", ".hcl"} or "dockerfile" in file_path.name.lower():
                return cls._analyze_infra(content, relative_path)
            elif ext in {".yaml", ".yml", ".json", ".toml", ".xml", ".properties"}:
                return cls._analyze_config(content, relative_path)
        except Exception:
            pass

        return []

    # -------------------------------------------------------------------------
    # Python Parser (Standard Library AST)
    # -------------------------------------------------------------------------
    @classmethod
    def _analyze_python(cls, content: str, rel_path: str) -> List[SymbolRecord]:
        symbols: List[SymbolRecord] = []
        try:
            tree = ast.parse(content)
        except SyntaxError:
            # Fallback for malformed Python files
            return cls._fallback_regex_python(content, rel_path)

        # Collect file-level imports
        file_imports: List[str] = []
        for node in tree.body:
            if isinstance(node, ast.Import):
                for alias in node.names:
                    file_imports.append(alias.name)
            elif isinstance(node, ast.ImportFrom):
                mod = node.module or ""
                for alias in node.names:
                    file_imports.append(f"{mod}.{alias.name}" if mod else alias.name)

        def extract_calls(node: ast.AST) -> List[str]:
            calls: List[str] = []
            for child in ast.walk(node):
                if isinstance(child, ast.Call):
                    if isinstance(child.func, ast.Name):
                        calls.append(child.func.id)
                    elif isinstance(child.func, ast.Attribute):
                        calls.append(child.func.attr)
            return sorted(list(set(calls)))

        for node in tree.body:
            if isinstance(node, ast.ClassDef):
                doc = ast.get_docstring(node)
                class_calls = extract_calls(node)
                bases = []
                for b in node.bases:
                    if isinstance(b, ast.Name):
                        bases.append(b.id)
                    elif isinstance(b, ast.Attribute):
                        bases.append(b.attr)

                class_symbol = SymbolRecord(
                    symbol_id=f"{rel_path}::{node.name}",
                    name=node.name,
                    symbol_type=SymbolType.CLASS,
                    file_path=rel_path,
                    start_line=node.lineno,
                    end_line=getattr(node, "end_lineno", node.lineno),
                    parent_symbol=None,
                    docstring=doc,
                    imported_dependencies=file_imports,
                    extracted_references=class_calls,
                    modifiers=["class"] + ([f"extends:{','.join(bases)}"] if bases else []),
                    annotations=[cls._ast_decorator_name(d) for d in node.decorator_list]
                )
                symbols.append(class_symbol)

                # Class methods
                for item in node.body:
                    if isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)):
                        method_doc = ast.get_docstring(item)
                        method_calls = extract_calls(item)
                        is_async = isinstance(item, ast.AsyncFunctionDef)
                        mod_list = ["async", "method"] if is_async else ["method"]
                        symbols.append(SymbolRecord(
                            symbol_id=f"{rel_path}::{node.name}::{item.name}",
                            name=item.name,
                            symbol_type=SymbolType.METHOD,
                            file_path=rel_path,
                            start_line=item.lineno,
                            end_line=getattr(item, "end_lineno", item.lineno),
                            parent_symbol=node.name,
                            docstring=method_doc,
                            imported_dependencies=file_imports,
                            extracted_references=method_calls,
                            modifiers=mod_list,
                            annotations=[cls._ast_decorator_name(d) for d in item.decorator_list]
                        ))

            elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                fn_doc = ast.get_docstring(node)
                fn_calls = extract_calls(node)
                is_async = isinstance(node, ast.AsyncFunctionDef)
                symbols.append(SymbolRecord(
                    symbol_id=f"{rel_path}::{node.name}",
                    name=node.name,
                    symbol_type=SymbolType.FUNCTION,
                    file_path=rel_path,
                    start_line=node.lineno,
                    end_line=getattr(node, "end_lineno", node.lineno),
                    parent_symbol=None,
                    docstring=fn_doc,
                    imported_dependencies=file_imports,
                    extracted_references=fn_calls,
                    modifiers=["async", "function"] if is_async else ["function"],
                    annotations=[cls._ast_decorator_name(d) for d in node.decorator_list]
                ))

        return symbols

    @classmethod
    def _ast_decorator_name(cls, node: ast.AST) -> str:
        if isinstance(node, ast.Name):
            return node.id
        elif isinstance(node, ast.Attribute):
            return f"{cls._ast_decorator_name(node.value)}.{node.attr}"
        elif isinstance(node, ast.Call):
            return cls._ast_decorator_name(node.func)
        return ""

    @classmethod
    def _fallback_regex_python(cls, content: str, rel_path: str) -> List[SymbolRecord]:
        symbols = []
        lines = content.splitlines()
        for idx, line in enumerate(lines, 1):
            m_class = re.match(r"^\s*class\s+([A-Za-z0-9_]+)", line)
            if m_class:
                symbols.append(SymbolRecord(
                    symbol_id=f"{rel_path}::{m_class.group(1)}",
                    name=m_class.group(1),
                    symbol_type=SymbolType.CLASS,
                    file_path=rel_path,
                    start_line=idx,
                    end_line=idx,
                    modifiers=["class"]
                ))
            m_fn = re.match(r"^\s*(?:async\s+)?def\s+([A-Za-z0-9_]+)", line)
            if m_fn:
                symbols.append(SymbolRecord(
                    symbol_id=f"{rel_path}::{m_fn.group(1)}",
                    name=m_fn.group(1),
                    symbol_type=SymbolType.FUNCTION,
                    file_path=rel_path,
                    start_line=idx,
                    end_line=idx,
                    modifiers=["function"]
                ))
        return symbols

    # -------------------------------------------------------------------------
    # Java Parser (Structural with Accurate Curly Brace Block Tracking)
    # -------------------------------------------------------------------------
    @classmethod
    def _analyze_java(cls, content: str, rel_path: str) -> List[SymbolRecord]:
        symbols: List[SymbolRecord] = []
        lines = content.splitlines()

        # Extract package and imports
        imports: List[str] = []
        pkg = ""
        for line in lines:
            line_s = line.strip()
            if line_s.startswith("package ") and line_s.endswith(";"):
                pkg = line_s.replace("package ", "").replace(";", "").strip()
            elif line_s.startswith("import ") and line_s.endswith(";"):
                imp = line_s.replace("import ", "").replace("static ", "").replace(";", "").strip()
                imports.append(imp)

        # Tokenize lines with brace depth
        # Class pattern
        class_regex = re.compile(
            r'^\s*(?:@\w+(?:\([^)]*\))?\s*)*(?:public|protected|private)?\s*(?:abstract|final|static)?\s*(class|interface|enum|record)\s+([A-Za-z0-9_]+)(?:<[^>]+>)?(?:\s+extends\s+[A-Za-z0-9_., <>]+)?(?:\s+implements\s+[A-Za-z0-9_., <>]+)?'
        )
        method_regex = re.compile(
            r'^\s*(?:@\w+(?:\([^)]*\))?\s*)*(public|protected|private|static|final|synchronized|abstract|default|\s)+\s+([A-Za-z0-9_<>, \[\]]+)\s+([A-Za-z0-9_]+)\s*\(([^)]*)\)\s*(?:throws\s+[^{;]+)?'
        )

        current_class: Optional[Dict[str, Any]] = None
        current_method: Optional[Dict[str, Any]] = None
        brace_depth = 0
        pending_annotations: List[str] = []

        for i, line in enumerate(lines, 1):
            line_s = line.strip()

            # Collect annotations
            if line_s.startswith("@") and not line_s.startswith("@param") and not line_s.startswith("@return"):
                m_anno = re.match(r"@([A-Za-z0-9_]+)", line_s)
                if m_anno:
                    pending_annotations.append(m_anno.group(1))

            # Check class definition
            if not current_class:
                m_cls = class_regex.search(line)
                if m_cls:
                    kind = m_cls.group(1).upper()
                    c_name = m_cls.group(2)
                    st = SymbolType.INTERFACE if kind == "INTERFACE" else (
                        SymbolType.RECORD if kind == "RECORD" else (
                            SymbolType.ENUM if kind == "ENUM" else SymbolType.CLASS
                        )
                    )
                    current_class = {
                        "name": c_name,
                        "type": st,
                        "start_line": i,
                        "annotations": list(pending_annotations),
                        "brace_start": brace_depth,
                        "methods": []
                    }
                    pending_annotations = []

            # Check method definition inside class
            elif current_class and not current_method and brace_depth >= 1:
                # Avoid control flow keywords
                if not re.match(r'^\s*(if|for|while|switch|catch|return|throw)\b', line_s):
                    m_mth = method_regex.search(line)
                    if m_mth:
                        m_ret = m_mth.group(2).strip()
                        m_name = m_mth.group(3).strip()
                        if m_name not in {"if", "for", "while", "switch", "catch"}:
                            current_method = {
                                "name": m_name,
                                "return_type": m_ret,
                                "start_line": i,
                                "annotations": list(pending_annotations),
                                "brace_start": brace_depth,
                                "calls": []
                            }
                            pending_annotations = []

            # Track references / method calls inside method
            if current_method:
                for call_match in re.finditer(r'\b([A-Za-z0-9_]+)\s*\(', line):
                    call_name = call_match.group(1)
                    if call_name not in {"if", "for", "while", "switch", "catch", "new", current_method["name"]}:
                        current_method["calls"].append(call_name)

            # Update brace depth
            open_braces = line.count("{")
            close_braces = line.count("}")
            brace_depth += (open_braces - close_braces)

            # Check if method closed
            if current_method and brace_depth <= current_method["brace_start"]:
                symbols.append(SymbolRecord(
                    symbol_id=f"{rel_path}::{current_class['name']}::{current_method['name']}",
                    name=current_method["name"],
                    symbol_type=SymbolType.METHOD,
                    file_path=rel_path,
                    start_line=current_method["start_line"],
                    end_line=i,
                    parent_symbol=current_class["name"],
                    imported_dependencies=imports,
                    extracted_references=sorted(list(set(current_method["calls"]))),
                    modifiers=["method", current_method.get("return_type", "")],
                    annotations=current_method["annotations"]
                ))
                current_method = None

            # Check if class closed
            if current_class and brace_depth <= current_class["brace_start"]:
                symbols.append(SymbolRecord(
                    symbol_id=f"{rel_path}::{current_class['name']}",
                    name=current_class["name"],
                    symbol_type=current_class["type"],
                    file_path=rel_path,
                    start_line=current_class["start_line"],
                    end_line=i,
                    parent_symbol=None,
                    imported_dependencies=imports,
                    extracted_references=[],
                    modifiers=[current_class["type"].value.lower()],
                    annotations=current_class["annotations"]
                ))
                current_class = None

        return symbols

    # -------------------------------------------------------------------------
    # JavaScript / TypeScript Parser
    # -------------------------------------------------------------------------
    @classmethod
    def _analyze_js_ts(cls, content: str, rel_path: str) -> List[SymbolRecord]:
        symbols: List[SymbolRecord] = []
        lines = content.splitlines()

        # Imports
        imports: List[str] = []
        import_regex = re.compile(r'import\s+(?:\{[^}]*\}|[A-Za-z0-9_*$\s,]+)\s+from\s+[\'"]([^\'"]+)[\'"]')
        require_regex = re.compile(r'(?:const|let|var)\s+.*?=\s*require\([\'"]([^\'"]+)[\'"]\)')

        for line in lines:
            m_imp = import_regex.search(line)
            if m_imp:
                imports.append(m_imp.group(1))
            m_req = require_regex.search(line)
            if m_req:
                imports.append(m_req.group(1))

        # Class & Interface regex
        class_regex = re.compile(r'^\s*(?:export\s+)?(?:default\s+)?(class|interface)\s+([A-Za-z0-9_$]+)')
        # Function regex
        func_regex = re.compile(r'^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+([A-Za-z0-9_$]+)')
        # Arrow function / const function
        arrow_regex = re.compile(r'^\s*(?:export\s+)?(?:const|let)\s+([A-Za-z0-9_$]+)\s*=\s*(?:async\s*)?\([^)]*\)\s*(?::\s*[^=]+)?\s*=>')

        current_block: Optional[Dict[str, Any]] = None
        brace_depth = 0

        for i, line in enumerate(lines, 1):
            # Check class/interface
            m_cls = class_regex.search(line)
            if m_cls and not current_block:
                kind = m_cls.group(1)
                st = SymbolType.INTERFACE if kind == "interface" else SymbolType.CLASS
                current_block = {
                    "name": m_cls.group(2),
                    "type": st,
                    "start_line": i,
                    "brace_start": brace_depth,
                    "calls": []
                }
            elif not current_block:
                m_fn = func_regex.search(line)
                if m_fn:
                    current_block = {
                        "name": m_fn.group(1),
                        "type": SymbolType.FUNCTION,
                        "start_line": i,
                        "brace_start": brace_depth,
                        "calls": []
                    }
                else:
                    m_arr = arrow_regex.search(line)
                    if m_arr:
                        current_block = {
                            "name": m_arr.group(1),
                            "type": SymbolType.FUNCTION,
                            "start_line": i,
                            "brace_start": brace_depth,
                            "calls": []
                        }

            if current_block:
                for call_match in re.finditer(r'\b([A-Za-z0-9_$]+)\s*\(', line):
                    call_name = call_match.group(1)
                    if call_name not in {"if", "for", "while", "switch", "catch", "require", "import", current_block["name"]}:
                        current_block["calls"].append(call_name)

            open_b = line.count("{")
            close_b = line.count("}")
            brace_depth += (open_b - close_b)

            if current_block and brace_depth <= current_block["brace_start"]:
                symbols.append(SymbolRecord(
                    symbol_id=f"{rel_path}::{current_block['name']}",
                    name=current_block["name"],
                    symbol_type=current_block["type"],
                    file_path=rel_path,
                    start_line=current_block["start_line"],
                    end_line=i,
                    parent_symbol=None,
                    imported_dependencies=imports,
                    extracted_references=sorted(list(set(current_block["calls"]))),
                    modifiers=[current_block["type"].value.lower()]
                ))
                current_block = None

        return symbols

    # -------------------------------------------------------------------------
    # Go Parser
    # -------------------------------------------------------------------------
    @classmethod
    def _analyze_go(cls, content: str, rel_path: str) -> List[SymbolRecord]:
        symbols: List[SymbolRecord] = []
        lines = content.splitlines()
        imports: List[str] = []
        in_import_block = False

        for line in lines:
            trimmed = line.strip()
            if trimmed.startswith("import ("):
                in_import_block = True
                continue
            elif in_import_block:
                if trimmed == ")":
                    in_import_block = False
                elif trimmed:
                    m = re.search(r'["\']([^"\']+)["\']', trimmed)
                    if m:
                        imports.append(m.group(1))
            elif trimmed.startswith("import "):
                m = re.search(r'import\s+["\']([^"\']+)["\']', trimmed)
                if m:
                    imports.append(m.group(1))

        # Functions & Methods
        fn_regex = re.compile(r'^func\s+(?:\((?:[A-Za-z0-9_*$\s]+)\)\s+)?([A-Za-z0-9_]+)\s*\(')
        # Struct / Interface
        type_regex = re.compile(r'^type\s+([A-Za-z0-9_]+)\s+(struct|interface)')

        for i, line in enumerate(lines, 1):
            m_fn = fn_regex.match(line.strip())
            if m_fn:
                name = m_fn.group(1)
                is_method = "(" in line[:line.find(name)]
                symbols.append(SymbolRecord(
                    symbol_id=f"{rel_path}::{name}",
                    name=name,
                    symbol_type=SymbolType.METHOD if is_method else SymbolType.FUNCTION,
                    file_path=rel_path,
                    start_line=i,
                    end_line=i,
                    imported_dependencies=imports,
                    modifiers=["public" if name[0].isupper() else "private"]
                ))
            m_type = type_regex.match(line.strip())
            if m_type:
                name = m_type.group(1)
                kind = m_type.group(2)
                symbols.append(SymbolRecord(
                    symbol_id=f"{rel_path}::{name}",
                    name=name,
                    symbol_type=SymbolType.INTERFACE if kind == "interface" else SymbolType.CLASS,
                    file_path=rel_path,
                    start_line=i,
                    end_line=i,
                    imported_dependencies=imports,
                    modifiers=[kind]
                ))
        return symbols

    # -------------------------------------------------------------------------
    # C# Parser
    # -------------------------------------------------------------------------
    @classmethod
    def _analyze_csharp(cls, content: str, rel_path: str) -> List[SymbolRecord]:
        symbols: List[SymbolRecord] = []
        lines = content.splitlines()
        usings: List[str] = []

        using_regex = re.compile(r'^\s*using\s+([A-Za-z0-9_.]+);')
        type_regex = re.compile(r'^\s*(?:public|private|internal|protected)?\s*(?:static|abstract|sealed)?\s*(class|interface|record|struct)\s+([A-Za-z0-9_]+)')
        method_regex = re.compile(r'^\s*(?:public|private|internal|protected)?\s*(?:static|async|virtual|override)?\s*[A-Za-z0-9_<>\[\],\s]+\s+([A-Za-z0-9_]+)\s*\([^)]*\)\s*(?:where\s+.*)?(?:\s*\{|\s*=>)')

        for i, line in enumerate(lines, 1):
            m_u = using_regex.match(line)
            if m_u:
                usings.append(m_u.group(1))
            m_t = type_regex.match(line)
            if m_t:
                kind, name = m_t.group(1), m_t.group(2)
                st = SymbolType.INTERFACE if kind == "interface" else SymbolType.CLASS
                symbols.append(SymbolRecord(
                    symbol_id=f"{rel_path}::{name}",
                    name=name,
                    symbol_type=st,
                    file_path=rel_path,
                    start_line=i,
                    end_line=i,
                    imported_dependencies=usings,
                    modifiers=[kind]
                ))
            m_m = method_regex.match(line)
            if m_m and not m_t:
                name = m_m.group(1)
                if name not in {"if", "while", "for", "switch", "catch", "using"}:
                    symbols.append(SymbolRecord(
                        symbol_id=f"{rel_path}::{name}",
                        name=name,
                        symbol_type=SymbolType.METHOD,
                        file_path=rel_path,
                        start_line=i,
                        end_line=i,
                        imported_dependencies=usings
                    ))
        return symbols

    # -------------------------------------------------------------------------
    # PHP Parser
    # -------------------------------------------------------------------------
    @classmethod
    def _analyze_php(cls, content: str, rel_path: str) -> List[SymbolRecord]:
        symbols: List[SymbolRecord] = []
        lines = content.splitlines()
        uses: List[str] = []

        use_regex = re.compile(r'^\s*use\s+([A-Za-z0-9_\\]+);')
        class_regex = re.compile(r'^\s*(?:final|abstract)?\s*(class|interface|trait)\s+([A-Za-z0-9_]+)')
        func_regex = re.compile(r'^\s*(?:public|private|protected)?\s*(?:static)?\s*function\s+([A-Za-z0-9_]+)\s*\(')

        for i, line in enumerate(lines, 1):
            m_u = use_regex.match(line)
            if m_u:
                uses.append(m_u.group(1))
            m_c = class_regex.search(line)
            if m_c:
                kind, name = m_c.group(1), m_c.group(2)
                symbols.append(SymbolRecord(
                    symbol_id=f"{rel_path}::{name}",
                    name=name,
                    symbol_type=SymbolType.INTERFACE if kind == "interface" else SymbolType.CLASS,
                    file_path=rel_path,
                    start_line=i,
                    end_line=i,
                    imported_dependencies=uses,
                    modifiers=[kind]
                ))
            m_f = func_regex.search(line)
            if m_f:
                name = m_f.group(1)
                symbols.append(SymbolRecord(
                    symbol_id=f"{rel_path}::{name}",
                    name=name,
                    symbol_type=SymbolType.METHOD,
                    file_path=rel_path,
                    start_line=i,
                    end_line=i,
                    imported_dependencies=uses
                ))
        return symbols

    # -------------------------------------------------------------------------
    # Ruby Parser
    # -------------------------------------------------------------------------
    @classmethod
    def _analyze_ruby(cls, content: str, rel_path: str) -> List[SymbolRecord]:
        symbols: List[SymbolRecord] = []
        lines = content.splitlines()
        requires: List[str] = []

        req_regex = re.compile(r'^\s*require(?:_relative)?\s+[\'"]([^\'"]+)[\'"]')
        class_regex = re.compile(r'^\s*(class|module)\s+([A-Za-z0-9_:]+)')
        def_regex = re.compile(r'^\s*def\s+([A-Za-z0-9_!?.]+)')

        for i, line in enumerate(lines, 1):
            m_r = req_regex.match(line)
            if m_r:
                requires.append(m_r.group(1))
            m_c = class_regex.match(line)
            if m_c:
                kind, name = m_c.group(1), m_c.group(2)
                symbols.append(SymbolRecord(
                    symbol_id=f"{rel_path}::{name}",
                    name=name,
                    symbol_type=SymbolType.CLASS,
                    file_path=rel_path,
                    start_line=i,
                    end_line=i,
                    imported_dependencies=requires,
                    modifiers=[kind]
                ))
            m_d = def_regex.match(line)
            if m_d:
                name = m_d.group(1)
                symbols.append(SymbolRecord(
                    symbol_id=f"{rel_path}::{name}",
                    name=name,
                    symbol_type=SymbolType.METHOD,
                    file_path=rel_path,
                    start_line=i,
                    end_line=i,
                    imported_dependencies=requires
                ))
        return symbols

    # -------------------------------------------------------------------------
    # Kotlin Parser
    # -------------------------------------------------------------------------
    @classmethod
    def _analyze_kotlin(cls, content: str, rel_path: str) -> List[SymbolRecord]:
        symbols: List[SymbolRecord] = []
        lines = content.splitlines()
        imports: List[str] = []

        imp_regex = re.compile(r'^\s*import\s+([A-Za-z0-9_.*]+)')
        type_regex = re.compile(r'^\s*(?:open|data|abstract|sealed|internal|public)?\s*(class|interface|object)\s+([A-Za-z0-9_]+)')
        fun_regex = re.compile(r'^\s*(?:override|open|suspend|internal|public|private)?\s*fun\s+(?:<[^>]+>\s*)?([A-Za-z0-9_]+)\s*\(')

        for i, line in enumerate(lines, 1):
            m_i = imp_regex.match(line)
            if m_i:
                imports.append(m_i.group(1))
            m_t = type_regex.match(line)
            if m_t:
                kind, name = m_t.group(1), m_t.group(2)
                st = SymbolType.INTERFACE if kind == "interface" else SymbolType.CLASS
                symbols.append(SymbolRecord(
                    symbol_id=f"{rel_path}::{name}",
                    name=name,
                    symbol_type=st,
                    file_path=rel_path,
                    start_line=i,
                    end_line=i,
                    imported_dependencies=imports,
                    modifiers=[kind]
                ))
            m_f = fun_regex.match(line)
            if m_f:
                name = m_f.group(1)
                symbols.append(SymbolRecord(
                    symbol_id=f"{rel_path}::{name}",
                    name=name,
                    symbol_type=SymbolType.FUNCTION,
                    file_path=rel_path,
                    start_line=i,
                    end_line=i,
                    imported_dependencies=imports
                ))
        return symbols

    # -------------------------------------------------------------------------
    # Shell Script Parser
    # -------------------------------------------------------------------------
    @classmethod
    def _analyze_shell(cls, content: str, rel_path: str) -> List[SymbolRecord]:
        symbols: List[SymbolRecord] = []
        lines = content.splitlines()
        sources: List[str] = []

        src_regex = re.compile(r'^\s*(?:\.|source)\s+([^\s;]+)')
        fn_regex = re.compile(r'^\s*(?:function\s+)?([A-Za-z0-9_]+)\s*\(\s*\)\s*\{?')

        for i, line in enumerate(lines, 1):
            m_s = src_regex.match(line)
            if m_s:
                sources.append(m_s.group(1))
            m_fn = fn_regex.match(line)
            if m_fn:
                name = m_fn.group(1)
                symbols.append(SymbolRecord(
                    symbol_id=f"{rel_path}::{name}",
                    name=name,
                    symbol_type=SymbolType.FUNCTION,
                    file_path=rel_path,
                    start_line=i,
                    end_line=i,
                    imported_dependencies=sources
                ))
        return symbols

    # -------------------------------------------------------------------------
    # Infrastructure (Dockerfile & Terraform) Parser
    # -------------------------------------------------------------------------
    @classmethod
    def _analyze_infra(cls, content: str, rel_path: str) -> List[SymbolRecord]:
        symbols: List[SymbolRecord] = []
        lines = content.splitlines()

        # Dockerfile
        if "dockerfile" in rel_path.lower():
            for i, line in enumerate(lines, 1):
                trimmed = line.strip()
                if trimmed.upper().startswith("FROM "):
                    img = trimmed.split()[1] if len(trimmed.split()) > 1 else "base"
                    symbols.append(SymbolRecord(
                        symbol_id=f"{rel_path}::FROM::{img}",
                        name=f"FROM {img}",
                        symbol_type=SymbolType.VARIABLE,
                        file_path=rel_path,
                        start_line=i,
                        end_line=i,
                        imported_dependencies=[img],
                        modifiers=["docker-base-image"]
                    ))
                elif trimmed.upper().startswith("EXPOSE "):
                    ports = trimmed[7:].strip()
                    symbols.append(SymbolRecord(
                        symbol_id=f"{rel_path}::EXPOSE::{ports}",
                        name=f"EXPOSE {ports}",
                        symbol_type=SymbolType.VARIABLE,
                        file_path=rel_path,
                        start_line=i,
                        end_line=i,
                        modifiers=["docker-port"]
                    ))
        # Terraform
        elif rel_path.endswith((".tf", ".hcl")):
            tf_block_regex = re.compile(r'^\s*(resource|variable|module|provider|output)\s+["\']?([A-Za-z0-9_-]+)["\']?\s*(?:["\']?([A-Za-z0-9_-]+)["\']?)?')
            for i, line in enumerate(lines, 1):
                m = tf_block_regex.match(line)
                if m:
                    kind = m.group(1)
                    type_or_name = m.group(2)
                    name = m.group(3) or type_or_name
                    symbols.append(SymbolRecord(
                        symbol_id=f"{rel_path}::{kind}::{type_or_name}::{name}",
                        name=f"{kind}.{type_or_name}" if m.group(3) else f"{kind}.{name}",
                        symbol_type=SymbolType.CLASS if kind == "resource" else SymbolType.VARIABLE,
                        file_path=rel_path,
                        start_line=i,
                        end_line=i,
                        modifiers=[kind]
                    ))
        return symbols

    # -------------------------------------------------------------------------
    # Configuration Files (YAML / JSON / TOML / XML / Properties) Parser
    # -------------------------------------------------------------------------
    @classmethod
    def _analyze_config(cls, content: str, rel_path: str) -> List[SymbolRecord]:
        symbols: List[SymbolRecord] = []
        lines = content.splitlines()

        # Extract top-level or security keys (security, auth, server, db, cors, etc.)
        sec_pattern = re.compile(r'^\s*([A-Za-z0-9_.-]+)\s*[:=]\s*(.*)')
        for i, line in enumerate(lines, 1):
            m = sec_pattern.match(line)
            if m:
                key = m.group(1).strip()
                val = m.group(2).strip()
                key_lower = key.lower()
                if any(k in key_lower for k in ("sec", "auth", "cors", "token", "ssl", "port", "host", "pass", "secret", "db", "rate")):
                    symbols.append(SymbolRecord(
                        symbol_id=f"{rel_path}::{key}",
                        name=key,
                        symbol_type=SymbolType.VARIABLE,
                        file_path=rel_path,
                        start_line=i,
                        end_line=i,
                        modifiers=["security-config"] if any(s in key_lower for s in ("auth", "sec", "cors", "token", "ssl", "rate")) else ["config-property"]
                    ))
        return symbols
