import pytest
from pathlib import Path
from app.context.engine import RepositoryContextEngine

def test_java_spring_boot_inspection(tmp_path: Path):
    # Setup Spring Boot fixture
    pom = tmp_path / "pom.xml"
    pom.write_text("""<project xmlns="http://maven.apache.org/POM/4.0.0">
        <modelVersion>4.0.0</modelVersion>
        <groupId>net.jqube</groupId>
        <artifactId>demo</artifactId>
        <version>1.0.0</version>
        <dependencies>
            <dependency>
                <groupId>org.springframework.boot</groupId>
                <artifactId>spring-boot-starter-web</artifactId>
                <version>3.2.0</version>
            </dependency>
        </dependencies>
    </project>""", encoding="utf-8")

    app_yml = tmp_path / "application.yml"
    app_yml.write_text("""server:
  port: 8080
spring:
  application:
    name: jqube-demo
""", encoding="utf-8")

    src_dir = tmp_path / "src" / "main" / "java" / "net" / "jqube"
    src_dir.mkdir(parents=True)
    java_file = src_dir / "DemoController.java"
    java_file.write_text("""package net.jqube;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.GetMapping;

@RestController
public class DemoController {
    @GetMapping("/hello")
    public String hello() {
        return "Hello World";
    }
}
""", encoding="utf-8")

    overview = RepositoryContextEngine.inspect_repository(str(tmp_path))

    assert overview.primary_language == "Java"
    assert any(l.language == "Java" for l in overview.languages)
    assert any(b.name == "Maven" for b in overview.build_systems)
    assert any(f.name == "Spring Boot" and f.confidence == "CONFIRMED" for f in overview.frameworks)
    assert "pom.xml" in overview.manifest_files

def test_react_typescript_inspection(tmp_path: Path):
    pkg_json = tmp_path / "package.json"
    pkg_json.write_text("""{
        "name": "react-app",
        "version": "1.0.0",
        "dependencies": {
            "react": "^18.2.0",
            "react-dom": "^18.2.0"
        },
        "devDependencies": {
            "typescript": "^5.0.0",
            "vite": "^5.0.0"
        }
    }""", encoding="utf-8")

    vite_cfg = tmp_path / "vite.config.ts"
    vite_cfg.write_text("export default {};", encoding="utf-8")

    src_dir = tmp_path / "src"
    src_dir.mkdir()
    app_tsx = src_dir / "App.tsx"
    app_tsx.write_text("""import React from 'react';
export const App: React.FC = () => <div>App</div>;
""", encoding="utf-8")

    overview = RepositoryContextEngine.inspect_repository(str(tmp_path))

    assert overview.primary_language == "TypeScript"
    assert any(f.name == "React" for f in overview.frameworks)
    assert any(f.name == "Vite" for f in overview.frameworks)
    assert any(b.name == "npm" for b in overview.build_systems)

def test_python_fastapi_inspection(tmp_path: Path):
    req_file = tmp_path / "requirements.txt"
    req_file.write_text("""fastapi>=0.110.0
uvicorn>=0.28.0
pydantic>=2.0.0
""", encoding="utf-8")

    main_py = tmp_path / "main.py"
    main_py.write_text("""from fastapi import FastAPI
app = FastAPI()
@app.get("/")
def read_root():
    return {"hello": "world"}
""", encoding="utf-8")

    overview = RepositoryContextEngine.inspect_repository(str(tmp_path))

    assert overview.primary_language == "Python"
    assert any(f.name == "FastAPI" for f in overview.frameworks)
    assert any(b.name == "pip / requirements" for b in overview.build_systems)

def test_mixed_language_inspection(tmp_path: Path):
    # Java file
    java_dir = tmp_path / "backend"
    java_dir.mkdir()
    (java_dir / "App.java").write_text("public class App {}", encoding="utf-8")

    # Python file
    py_dir = tmp_path / "scripts"
    py_dir.mkdir()
    (py_dir / "tool.py").write_text("print('hello')", encoding="utf-8")

    # TypeScript file
    ts_dir = tmp_path / "frontend"
    ts_dir.mkdir()
    (ts_dir / "index.ts").write_text("const x: number = 42;", encoding="utf-8")

    overview = RepositoryContextEngine.inspect_repository(str(tmp_path))

    detected_langs = {l.language for l in overview.languages}
    assert "Java" in detected_langs
    assert "Python" in detected_langs
    assert "TypeScript" in detected_langs
    assert overview.total_files == 3

def test_unrecognized_framework_inspection(tmp_path: Path):
    plain_file = tmp_path / "script.sh"
    plain_file.write_text("#!/bin/bash\necho hello", encoding="utf-8")

    overview = RepositoryContextEngine.inspect_repository(str(tmp_path))

    assert overview.primary_language == "Shell"
    assert len(overview.frameworks) == 0

def test_empty_repository_inspection(tmp_path: Path):
    overview = RepositoryContextEngine.inspect_repository(str(tmp_path))

    assert overview.total_files == 0
    assert overview.primary_language is None
    assert len(overview.languages) == 0
    assert len(overview.frameworks) == 0

def test_missing_and_malformed_manifest_inspection(tmp_path: Path):
    # Broken XML
    bad_pom = tmp_path / "pom.xml"
    bad_pom.write_text("<project><unclosed>", encoding="utf-8")

    # Broken JSON
    bad_pkg = tmp_path / "package.json"
    bad_pkg.write_text("{ broken json", encoding="utf-8")

    valid_py = tmp_path / "app.py"
    valid_py.write_text("print(1)", encoding="utf-8")

    # Indexing must not crash
    overview = RepositoryContextEngine.inspect_repository(str(tmp_path))
    assert overview.total_files == 3
    assert overview.primary_language == "Python"
