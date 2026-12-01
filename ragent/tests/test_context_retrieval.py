import pytest
from pathlib import Path
from app.context.engine import RepositoryContextEngine
from app.context.models import ContextItemRelevance

@pytest.fixture
def vulnerable_repo(tmp_path: Path):
    # 1. pom.xml
    (tmp_path / "pom.xml").write_text("""<project xmlns="http://maven.apache.org/POM/4.0.0">
        <modelVersion>4.0.0</modelVersion>
        <groupId>net.jqube</groupId>
        <artifactId>vulnerable-app</artifactId>
        <version>1.0.0</version>
        <dependencies>
            <dependency>
                <groupId>org.springframework.boot</groupId>
                <artifactId>spring-boot-starter-web</artifactId>
                <version>3.2.0</version>
            </dependency>
            <dependency>
                <groupId>org.postgresql</groupId>
                <artifactId>postgresql</artifactId>
                <version>42.6.0</version>
            </dependency>
        </dependencies>
    </project>""", encoding="utf-8")

    # 2. application.yml
    (tmp_path / "application.yml").write_text("""spring:
  datasource:
    url: jdbc:postgresql://localhost:5432/jqube
    username: postgres
""", encoding="utf-8")

    # 3. Source directory
    src = tmp_path / "src" / "main" / "java" / "net" / "jqube"
    src.mkdir(parents=True)

    # UserRepository.java with SQL injection vulnerability
    repo_file = src / "UserRepository.java"
    repo_file.write_text("""package net.jqube;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;

public class UserRepository {
    private final Connection connection;

    public UserRepository(Connection connection) {
        this.connection = connection;
    }

    public String findUser(String username) throws Exception {
        String sql = "SELECT * FROM users WHERE username = '" + username + "'";
        Statement stmt = connection.createStatement();
        ResultSet rs = stmt.executeQuery(sql);
        return rs.next() ? rs.getString("id") : null;
    }
}
""", encoding="utf-8")

    # UserService.java referencing UserRepository
    service_file = src / "UserService.java"
    service_file.write_text("""package net.jqube;

import net.jqube.UserRepository;

public class UserService {
    private final UserRepository userRepository;

    public UserService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    public String getUser(String name) throws Exception {
        return userRepository.findUser(name);
    }
}
""", encoding="utf-8")

    # 4. Test directory
    test_dir = tmp_path / "src" / "test" / "java" / "net" / "jqube"
    test_dir.mkdir(parents=True)

    test_file = test_dir / "UserRepositoryTest.java"
    test_file.write_text("""package net.jqube;

import org.junit.jupiter.api.Test;

public class UserRepositoryTest {
    @Test
    public void testFindUser() {
        // test implementation
    }
}
""", encoding="utf-8")

    return tmp_path

def test_vulnerability_context_retrieval(vulnerable_repo: Path):
    finding = {
        "finding_id": "find-sqli-01",
        "rule_id": "java.sql.sqli",
        "title": "SQL Injection in findUser",
        "severity": "HIGH",
        "file_path": "src/main/java/net/jqube/UserRepository.java",
        "line_number": 15,
        "cwe": "CWE-89"
    }

    ctx = RepositoryContextEngine.get_vulnerability_context(
        workspace_path=str(vulnerable_repo),
        finding=finding
    )

    assert "repository" in ctx
    assert "findingContext" in ctx
    assert "retrievedItems" in ctx
    assert "contextBudget" in ctx

    items = ctx["retrievedItems"]
    assert len(items) >= 2

    # Direct vulnerability item
    direct_item = next(i for i in items if i["relevance"] == ContextItemRelevance.DIRECT_VULNERABILITY.value)
    assert "UserRepository.java" in direct_item["file_path"]
    assert direct_item["score"] == 1.0
    assert direct_item["containing_symbol"] == "findUser"
    assert "SELECT * FROM users" in direct_item["content"]

    # Check that relevance ordering is strictly non-increasing
    scores = [i["score"] for i in items]
    assert scores == sorted(scores, reverse=True)

    # Verify related test retrieved
    test_item = next((i for i in items if i["relevance"] == ContextItemRelevance.RELATED_TEST.value), None)
    assert test_item is not None
    assert "UserRepositoryTest.java" in test_item["file_path"]

    # Verify configuration retrieved for SQL
    config_item = next((i for i in items if i["relevance"] == ContextItemRelevance.RELEVANT_CONFIG.value), None)
    assert config_item is not None
    assert "application.yml" in config_item["file_path"]

def test_missing_affected_file_graceful_handling(vulnerable_repo: Path):
    finding = {
        "finding_id": "find-missing-01",
        "rule_id": "generic.rule",
        "title": "Missing File Finding",
        "file_path": "non/existent/Path.java",
        "line_number": 10
    }

    # Must not raise exception
    ctx = RepositoryContextEngine.get_vulnerability_context(
        workspace_path=str(vulnerable_repo),
        finding=finding
    )

    assert ctx["findingContext"]["affectedFile"] == "non/existent/Path.java"
    assert ctx["findingContext"]["containingSymbol"] is None
