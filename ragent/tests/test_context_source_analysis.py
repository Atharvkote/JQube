import pytest
from pathlib import Path
from app.context.source_analyzer import SourceCodeAnalyzer
from app.context.symbol_index import SymbolIndex
from app.context.models import SymbolType, RelationType

def test_java_source_analysis(tmp_path: Path):
    java_file = tmp_path / "UserService.java"
    java_file.write_text("""package net.jqube.service;

import net.jqube.repo.UserRepository;
import net.jqube.model.User;
import org.springframework.stereotype.Service;

@Service
public class UserService {

    private final UserRepository userRepository;

    public UserService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    public User authenticate(String username, String password) {
        User user = userRepository.findByUsername(username);
        if (user != null && user.verifyPassword(password)) {
            return user;
        }
        return null;
    }
}
""", encoding="utf-8")

    symbols = SourceCodeAnalyzer.analyze_source_file(java_file, "UserService.java", "Java")

    # Class symbol
    class_syms = [s for s in symbols if s.symbol_type == SymbolType.CLASS]
    assert len(class_syms) == 1
    c = class_syms[0]
    assert c.name == "UserService"
    assert "Service" in c.annotations
    assert "net.jqube.repo.UserRepository" in c.imported_dependencies

    # Method symbols
    method_syms = [s for s in symbols if s.symbol_type == SymbolType.METHOD]
    method_names = {m.name for m in method_syms}
    assert "authenticate" in method_names
    assert "UserService" in method_names  # constructor

    auth_m = next(m for m in method_syms if m.name == "authenticate")
    assert auth_m.parent_symbol == "UserService"
    assert auth_m.start_line > c.start_line
    assert auth_m.end_line <= c.end_line
    assert "findByUsername" in auth_m.extracted_references

def test_typescript_source_analysis(tmp_path: Path):
    ts_file = tmp_path / "AuthService.ts"
    ts_file.write_text("""import { apiClient } from './api';
import { User, Credentials } from '../types';

export interface AuthSession {
    token: string;
    expiresAt: number;
}

export class AuthService {
    async login(creds: Credentials): Promise<AuthSession> {
        const response = await apiClient.post('/login', creds);
        return response.data;
    }
}

export const logout = async (): Promise<void> => {
    await apiClient.post('/logout');
};
""", encoding="utf-8")

    symbols = SourceCodeAnalyzer.analyze_source_file(ts_file, "AuthService.ts", "TypeScript")

    names = {s.name: s for s in symbols}
    assert "AuthSession" in names
    assert names["AuthSession"].symbol_type == SymbolType.INTERFACE

    assert "AuthService" in names
    assert names["AuthService"].symbol_type == SymbolType.CLASS

    assert "logout" in names
    assert names["logout"].symbol_type == SymbolType.FUNCTION

    assert "./api" in names["AuthService"].imported_dependencies

def test_python_source_analysis(tmp_path: Path):
    py_file = tmp_path / "engine.py"
    py_file.write_text('''import os
from typing import List, Optional

class BaseEngine:
    pass

class RuleEngine(BaseEngine):
    """Executes security remediation rules."""

    @classmethod
    async def evaluate_rule(cls, rule_id: str, context: dict) -> bool:
        """Evaluates a single rule."""
        sanitized = cls._sanitize(rule_id)
        return True

    @staticmethod
    def _sanitize(val: str) -> str:
        return val.strip()

def standalone_helper(x: int) -> int:
    return x * 2
''', encoding="utf-8")

    symbols = SourceCodeAnalyzer.analyze_source_file(py_file, "engine.py", "Python")

    sym_by_name = {s.name: s for s in symbols}
    assert "BaseEngine" in sym_by_name
    assert "RuleEngine" in sym_by_name
    rule_engine = sym_by_name["RuleEngine"]
    assert rule_engine.docstring == "Executes security remediation rules."
    assert "extends:BaseEngine" in rule_engine.modifiers

    # Method check
    methods = [s for s in symbols if s.parent_symbol == "RuleEngine"]
    method_names = {m.name for m in methods}
    assert "evaluate_rule" in method_names
    assert "_sanitize" in method_names

    eval_m = next(m for m in methods if m.name == "evaluate_rule")
    assert "async" in eval_m.modifiers
    assert "classmethod" in eval_m.annotations
    assert "_sanitize" in eval_m.extracted_references

    # Function check
    assert "standalone_helper" in sym_by_name
    assert sym_by_name["standalone_helper"].symbol_type == SymbolType.FUNCTION

def test_malformed_source_handling(tmp_path: Path):
    # Malformed python with syntax error
    bad_py = tmp_path / "broken.py"
    bad_py.write_text("""def unclosed_fn(x
class BrokenClass:
    pass
""", encoding="utf-8")

    # Should not crash, uses fallback
    symbols = SourceCodeAnalyzer.analyze_source_file(bad_py, "broken.py", "Python")
    names = {s.name for s in symbols}
    assert "BrokenClass" in names

def test_symbol_index_and_cross_file_relationships():
    index = SymbolIndex()

    # User Service symbol
    user_service = SourceCodeAnalyzer._analyze_java(
        """package net.jqube;
import net.jqube.UserRepository;
public class UserService {
    public void doWork() {
        findUser();
    }
}
""",
        "src/main/java/UserService.java"
    )

    # User Repository symbol
    user_repo = SourceCodeAnalyzer._analyze_java(
        """package net.jqube;
public class UserRepository {
    public void findUser() {}
}
""",
        "src/main/java/UserRepository.java"
    )

    # User Service Test symbol
    user_test = SourceCodeAnalyzer._analyze_java(
        """package net.jqube;
import net.jqube.UserService;
public class UserServiceTest {
    public void testWork() {
        doWork();
    }
}
""",
        "src/test/java/UserServiceTest.java"
    )

    index.add_symbols(user_service)
    index.add_symbols(user_repo)
    index.add_symbols(user_test)

    files = [
        "src/main/java/UserService.java",
        "src/main/java/UserRepository.java",
        "src/test/java/UserServiceTest.java"
    ]
    index.build_cross_file_relationships(files)

    # Test relation: UserServiceTest -> UserService
    test_relations = [
        r for r in index.cross_file_relations
        if r.relation_type == RelationType.TEST_RELATION
    ]
    assert len(test_relations) >= 1
    assert any(r.target_file == "src/main/java/UserService.java" for r in test_relations)

    # Import relation: UserService imports UserRepository
    import_relations = [
        r for r in index.cross_file_relations
        if r.relation_type == RelationType.EXPLICIT_IMPORT
    ]
    assert any(r.source_file == "src/main/java/UserService.java" and r.target_file == "src/main/java/UserRepository.java" for r in import_relations)

    # Find containing symbol by line
    containing = index.find_containing_symbol("src/main/java/UserService.java", 4)
    assert containing is not None
    assert containing.name == "doWork"
