from pathlib import Path
from typing import List, Dict, Set, Optional, Tuple
from .models import (
    FileNode, ProjectOverview, LanguageEvidence, FrameworkEvidence,
    BuildSystemEvidence, DependencyItem
)

FRAMEWORK_SIGNATURES = {
    # Java
    "Spring Boot": {
        "ecosystem": "Java",
        "deps": ["spring-boot", "spring-boot-starter"],
        "configs": ["application.yml", "application.yaml", "application.properties"],
        "imports": ["org.springframework.boot", "org.springframework.web", "org.springframework.stereotype"]
    },
    "Spring MVC": {
        "ecosystem": "Java",
        "deps": ["spring-webmvc", "spring-web"],
        "configs": [],
        "imports": ["org.springframework.web.servlet"]
    },
    "Quarkus": {
        "ecosystem": "Java",
        "deps": ["io.quarkus"],
        "configs": ["application.properties"],
        "imports": ["io.quarkus"]
    },
    "Micronaut": {
        "ecosystem": "Java",
        "deps": ["io.micronaut"],
        "configs": ["application.yml"],
        "imports": ["io.micronaut"]
    },
    # JavaScript / TypeScript
    "React": {
        "ecosystem": "JavaScript/TypeScript",
        "deps": ["react", "react-dom"],
        "configs": [],
        "imports": ["react", "react-dom"]
    },
    "Next.js": {
        "ecosystem": "JavaScript/TypeScript",
        "deps": ["next"],
        "configs": ["next.config.js", "next.config.ts", "next.config.mjs"],
        "imports": ["next/router", "next/navigation", "next/link"]
    },
    "Vite": {
        "ecosystem": "JavaScript/TypeScript",
        "deps": ["vite"],
        "configs": ["vite.config.js", "vite.config.ts", "vite.config.mjs"],
        "imports": ["vite"]
    },
    "Express": {
        "ecosystem": "JavaScript/TypeScript",
        "deps": ["express"],
        "configs": [],
        "imports": ["express"]
    },
    "Vue": {
        "ecosystem": "JavaScript/TypeScript",
        "deps": ["vue"],
        "configs": ["vue.config.js", "vite.config.ts"],
        "imports": ["vue"]
    },
    "Angular": {
        "ecosystem": "JavaScript/TypeScript",
        "deps": ["@angular/core"],
        "configs": ["angular.json"],
        "imports": ["@angular/core"]
    },
    # Python
    "FastAPI": {
        "ecosystem": "Python",
        "deps": ["fastapi"],
        "configs": [],
        "imports": ["fastapi"]
    },
    "Flask": {
        "ecosystem": "Python",
        "deps": ["flask"],
        "configs": [],
        "imports": ["flask"]
    },
    "Django": {
        "ecosystem": "Python",
        "deps": ["django"],
        "configs": ["manage.py"],
        "imports": ["django"]
    },
    # Go
    "Gin": {
        "ecosystem": "Go",
        "deps": ["github.com/gin-gonic/gin"],
        "configs": [],
        "imports": ["github.com/gin-gonic/gin"]
    },
    # Rust
    "Actix Web": {
        "ecosystem": "Rust",
        "deps": ["actix-web"],
        "configs": [],
        "imports": ["actix_web"]
    },
    "Axum": {
        "ecosystem": "Rust",
        "deps": ["axum"],
        "configs": [],
        "imports": ["axum"]
    }
}

BUILD_SYSTEM_SIGNATURES = [
    ("Maven", "pom.xml", "mvn"),
    ("Gradle", "build.gradle", "gradle"),
    ("Gradle (Kotlin)", "build.gradle.kts", "gradle"),
    ("npm", "package.json", "npm"),
    ("yarn", "yarn.lock", "yarn"),
    ("pnpm", "pnpm-lock.yaml", "pnpm"),
    ("pip / requirements", "requirements.txt", "pip"),
    ("Poetry / pyproject", "pyproject.toml", "poetry"),
    ("Go Modules", "go.mod", "go"),
    ("Cargo", "Cargo.toml", "cargo"),
    ("Composer", "composer.json", "composer"),
    ("Bundler", "Gemfile", "bundle")
]

PROGRAMMING_LANGUAGES = {
    "Java", "Python", "TypeScript", "JavaScript", "Go", "Rust", "C#", "C", "C++",
    "PHP", "Ruby", "Kotlin", "Scala", "Swift", "Shell", "PowerShell", "SQL"
}

class ProjectDetector:

    @classmethod
    def detect(
        cls,
        workspace_root: Path,
        nodes: List[FileNode],
        dependencies: List[DependencyItem]
    ) -> ProjectOverview:
        # 1. Languages
        lang_counts: Dict[str, int] = {}
        lang_files: Dict[str, List[str]] = {}
        total_source_files = 0

        for node in nodes:
            if node.language:
                lang = node.language
                lang_counts[lang] = lang_counts.get(lang, 0) + 1
                if len(lang_files.get(lang, [])) < 10:
                    lang_files.setdefault(lang, []).append(node.relative_path)
                if not node.is_binary:
                    total_source_files += 1

        languages: List[LanguageEvidence] = []
        for lang, count in sorted(lang_counts.items(), key=lambda x: x[1], reverse=True):
            pct = round((count / max(total_source_files, 1)) * 100, 2)
            languages.append(LanguageEvidence(
                language=lang,
                file_count=count,
                percentage=pct,
                evidence_files=lang_files.get(lang, [])
            ))

        # Determine primary programming language
        primary_language = None
        for lang_item in languages:
            if lang_item.language in PROGRAMMING_LANGUAGES:
                primary_language = lang_item.language
                break
        if not primary_language and languages:
            primary_language = languages[0].language

        # 2. Build Systems
        file_name_set = {n.file_name.lower() for n in nodes}
        rel_path_set = {n.relative_path.lower() for n in nodes}
        build_systems: List[BuildSystemEvidence] = []

        for name, build_file, pm in BUILD_SYSTEM_SIGNATURES:
            if build_file.lower() in file_name_set or build_file.lower() in rel_path_set:
                # Find matching file path
                matched_file = next(
                    (n.relative_path for n in nodes if n.file_name.lower() == build_file.lower()),
                    build_file
                )
                build_systems.append(BuildSystemEvidence(
                    name=name,
                    build_file=matched_file,
                    package_manager=pm
                ))

        # 3. Frameworks
        dep_names_lower = {d.name.lower(): d for d in dependencies}
        frameworks: List[FrameworkEvidence] = []

        for fw_name, spec in FRAMEWORK_SIGNATURES.items():
            matched_dep = None
            for d in spec["deps"]:
                # Check direct or prefix match
                for dep_key, dep_obj in dep_names_lower.items():
                    if d.lower() in dep_key:
                        matched_dep = dep_obj
                        break
                if matched_dep:
                    break

            matched_cfg = None
            for cfg in spec["configs"]:
                for node in nodes:
                    if node.file_name.lower() == cfg.lower():
                        matched_cfg = node.relative_path
                        break
                if matched_cfg:
                    break

            if matched_dep and matched_cfg:
                frameworks.append(FrameworkEvidence(
                    name=fw_name,
                    ecosystem=spec["ecosystem"],
                    evidence_type="DEPENDENCY_AND_CONFIG",
                    evidence_file=f"{matched_dep.manifest_file} & {matched_cfg}",
                    confidence="CONFIRMED",
                    details=f"Dependency: {matched_dep.name}:{matched_dep.version or 'unversioned'}, Config: {matched_cfg}"
                ))
            elif matched_dep:
                frameworks.append(FrameworkEvidence(
                    name=fw_name,
                    ecosystem=spec["ecosystem"],
                    evidence_type="DEPENDENCY",
                    evidence_file=matched_dep.manifest_file,
                    confidence="CONFIRMED",
                    details=f"Declared dependency: {matched_dep.name} (version {matched_dep.version or 'unversioned'})"
                ))
            elif matched_cfg:
                frameworks.append(FrameworkEvidence(
                    name=fw_name,
                    ecosystem=spec["ecosystem"],
                    evidence_type="CONFIG",
                    evidence_file=matched_cfg,
                    confidence="HIGH",
                    details=f"Framework configuration file present: {matched_cfg}"
                ))

        total_files = len(nodes)
        total_size = sum(n.size_bytes for n in nodes)

        return ProjectOverview(
            workspace_path=str(workspace_root).replace("\\", "/"),
            primary_language=primary_language,
            languages=languages,
            frameworks=frameworks,
            build_systems=build_systems,
            total_files=total_files,
            total_size_bytes=total_size
        )
