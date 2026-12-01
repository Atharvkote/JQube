import hashlib
import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Dict, Optional, Any
from .models import RepositoryFingerprint, FileCategory
from .snapshot import RepositorySnapshot

logger = logging.getLogger("ragent.context.fingerprint")

class RepositoryFingerprintEngine:
    """
    Constructs a structured, persistent security and architecture profile
    of the target repository. Inspects real manifests, source files, and configuration.
    Persisted against the repository commit SHA and invalidated on changes.
    """

    _cache: Dict[str, RepositoryFingerprint] = {}

    @classmethod
    def generate_fingerprint(
        cls,
        snapshot: RepositorySnapshot,
        force_regenerate: bool = False
    ) -> RepositoryFingerprint:
        workspace_path_str = str(snapshot.workspace_path).replace("\\", "/").lower()
        commit_sha = snapshot.commit_sha or "HEAD"
        cache_key = f"{workspace_path_str}@{commit_sha}"

        if not force_regenerate and cache_key in cls._cache:
            logger.debug(f"Returning cached fingerprint for {cache_key}")
            return cls._cache[cache_key]

        logger.info(f"Generating repository fingerprint for {workspace_path_str} (commit: {commit_sha})...")

        # 1. Languages
        languages: Dict[str, float] = {}
        if snapshot.overview and snapshot.overview.languages:
            for lang_ev in snapshot.overview.languages:
                languages[lang_ev.language] = round(lang_ev.percentage, 2)

        # 2. Frameworks
        frameworks: List[str] = []
        if snapshot.overview and snapshot.overview.frameworks:
            frameworks = [f.name for f in snapshot.overview.frameworks]

        # 3. Build systems & Dependency managers
        build_systems: List[str] = []
        dep_managers: List[str] = []
        if snapshot.overview and snapshot.overview.build_systems:
            for bs in snapshot.overview.build_systems:
                build_systems.append(bs.name)
                if bs.package_manager and bs.package_manager not in dep_managers:
                    dep_managers.append(bs.package_manager)

        # 4. Application Entry Points
        entry_points: List[str] = []
        for node in snapshot.nodes:
            name_lower = node.file_name.lower()
            if name_lower in ("main.py", "app.py", "server.js", "index.ts", "index.js", "main.go"):
                entry_points.append(node.relative_path)
            elif name_lower.endswith(".java"):
                # Check for @SpringBootApplication or main method
                syms = snapshot.symbol_index.find_by_file(node.relative_path)
                for s in syms:
                    if "main" == s.name or any("SpringBootApplication" in a for a in s.annotations):
                        entry_points.append(node.relative_path)
                        break

        # 5. Security Libraries
        sec_libs: List[str] = []
        known_sec_libs = {
            "spring-boot-starter-security": "Spring Security",
            "spring-security-web": "Spring Security",
            "jjwt": "JJWT (JSON Web Token)",
            "nimbus-jose-jwt": "Nimbus JOSE JWT",
            "helmet": "Helmet (HTTP Security Headers)",
            "bcrypt": "BCrypt Password Hashing",
            "passlib": "Passlib Security",
            "pyjwt": "PyJWT",
            "cors": "CORS Middleware",
            "express-rate-limit": "Express Rate Limit",
            "bucket4j": "Bucket4j Rate Limiting",
            "resilience4j": "Resilience4j",
            "redis": "Redis",
            "redisson": "Redisson Distributed Client"
        }
        for dep in snapshot.dependencies:
            dep_name_lower = dep.name.lower()
            for key, display in known_sec_libs.items():
                if key in dep_name_lower and display not in sec_libs:
                    sec_libs.append(display)

        # 6. Authentication & Authorization Strategy
        authn_strategy = "UNKNOWN"
        authz_strategy = "UNKNOWN"

        dep_names = " ".join([d.name.lower() for d in snapshot.dependencies])
        cfg_text = " ".join([
            " ".join(c.declared_keys).lower() for c in snapshot.configurations
        ])

        if "jwt" in dep_names or "jjwt" in dep_names or "token" in cfg_text:
            authn_strategy = "JWT_STATELESS"
        elif "oauth" in dep_names or "oauth2" in dep_names:
            authn_strategy = "OAUTH2_OIDC"
        elif "session" in cfg_text or "spring-security" in dep_names:
            authn_strategy = "SESSION_BASED"

        # Check for RBAC / Method security
        has_preauth = False
        for s in snapshot.symbol_index.symbols_by_id.values():
            if any("PreAuthorize" in a or "Secured" in a or "RolesAllowed" in a for a in s.annotations):
                has_preauth = True
                break

        if has_preauth:
            authz_strategy = "ROLE_BASED_ACCESS_CONTROL (RBAC)"
        elif "hasrole" in cfg_text or "authority" in cfg_text:
            authz_strategy = "URL_BASED_AUTHORIZATION"

        # 7. Database Technology
        db_tech: List[str] = []
        known_dbs = {
            "postgresql": "PostgreSQL",
            "mysql": "MySQL",
            "h2": "H2 Database",
            "sqlite": "SQLite",
            "redis": "Redis",
            "mongodb": "MongoDB",
            "hibernate": "Hibernate / JPA",
            "spring-boot-starter-data-jpa": "Spring Data JPA",
            "sqlalchemy": "SQLAlchemy",
            "prisma": "Prisma ORM"
        }
        for key, display in known_dbs.items():
            if key in dep_names and display not in db_tech:
                db_tech.append(display)

        # 8. Deployment & Container Configuration
        deploy_configs: List[str] = []
        container_configs: List[str] = []
        for node in snapshot.nodes:
            rel_lower = node.relative_path.lower()
            if "dockerfile" in rel_lower:
                container_configs.append(node.relative_path)
            elif "docker-compose" in rel_lower:
                deploy_configs.append(node.relative_path)
            elif rel_lower.endswith((".tf", ".hcl")):
                deploy_configs.append(node.relative_path)
            elif "k8s" in rel_lower or "kubernetes" in rel_lower:
                deploy_configs.append(node.relative_path)

        # 9. Test Frameworks
        test_frameworks: List[str] = []
        known_test = {
            "junit": "JUnit",
            "testng": "TestNG",
            "pytest": "Pytest",
            "jest": "Jest",
            "vitest": "Vitest",
            "mocha": "Mocha",
            "mockito": "Mockito"
        }
        for key, display in known_test.items():
            if key in dep_names and display not in test_frameworks:
                test_frameworks.append(display)

        # 10. Existing Security Controls
        existing_controls: List[str] = []
        for cfg in snapshot.configurations:
            keys_lower = [k.lower() for k in cfg.declared_keys]
            if any("csrf" in k for k in keys_lower) and "CSRF Protection" not in existing_controls:
                existing_controls.append("CSRF Protection")
            if any("cors" in k for k in keys_lower) and "CORS Allowlist" not in existing_controls:
                existing_controls.append("CORS Allowlist")
            if any("rate" in k or "limit" in k for k in keys_lower) and "Rate Limiting" not in existing_controls:
                existing_controls.append("Rate Limiting")
            if any("ssl" in k or "tls" in k for k in keys_lower) and "TLS/HTTPS" not in existing_controls:
                existing_controls.append("TLS/HTTPS")

        # 11. Fingerprint Hash
        raw_repr = (
            f"{commit_sha}|{sorted(list(languages.keys()))}|{sorted(frameworks)}|"
            f"{authn_strategy}|{authz_strategy}|{sorted(db_tech)}"
        )
        fp_hash = hashlib.sha256(raw_repr.encode("utf-8")).hexdigest()

        fingerprint = RepositoryFingerprint(
            repository_id=snapshot.repository_id,
            workspace_path=str(snapshot.workspace_path).replace("\\", "/"),
            commit_sha=commit_sha,
            languages=languages,
            frameworks=sorted(frameworks),
            build_systems=sorted(build_systems),
            dependency_managers=sorted(dep_managers),
            application_entry_points=sorted(entry_points)[:10],
            security_libraries=sorted(sec_libs),
            authentication_strategy=authn_strategy,
            authorization_strategy=authz_strategy,
            database_technology=sorted(db_tech),
            deployment_configuration=sorted(deploy_configs)[:10],
            container_configuration=sorted(container_configs)[:10],
            test_frameworks=sorted(test_frameworks),
            existing_security_controls=sorted(existing_controls),
            fingerprint_hash=fp_hash,
            generated_at=datetime.now(timezone.utc).isoformat()
        )

        cls._cache[cache_key] = fingerprint
        return fingerprint

    @classmethod
    def invalidate_cache(cls, workspace_path: Optional[str] = None):
        if workspace_path:
            norm = str(workspace_path).replace("\\", "/").lower()
            cls._cache = {k: v for k, v in cls._cache.items() if not k.startswith(norm)}
        else:
            cls._cache.clear()
