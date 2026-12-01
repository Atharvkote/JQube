import os
from pydantic import BaseModel
from dotenv import load_dotenv

load_dotenv()

class Settings(BaseModel):
    host: str = os.getenv("RAGENT_HOST", "0.0.0.0")
    port: int = int(os.getenv("RAGENT_PORT", "8000"))
    
    # Provider selection & governance
    ai_default_provider: str = os.getenv("AI_DEFAULT_PROVIDER", os.getenv("AI_PROVIDER", "ollama"))
    ai_provider: str = os.getenv("AI_PROVIDER", os.getenv("AI_DEFAULT_PROVIDER", "ollama"))
    ai_local_only: bool = os.getenv("AI_LOCAL_ONLY", "false").lower() in ("true", "1", "yes")
    ai_enable_fallback: bool = os.getenv("AI_ENABLE_FALLBACK", "true").lower() in ("true", "1", "yes")
    ai_fallback_provider: str = os.getenv("AI_FALLBACK_PROVIDER", "gemini")
    ai_max_retries: int = int(os.getenv("AI_MAX_RETRIES", "2"))

    # Ollama Local AI Configuration (Optimized for 16 GB machine)
    ollama_base_url: str = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
    ollama_default_model: str = os.getenv("OLLAMA_DEFAULT_MODEL", "qwen2.5-coder:7b")
    ollama_context_length: int = int(os.getenv("OLLAMA_CONTEXT_LENGTH", "8192"))
    ollama_max_concurrent_requests: int = int(os.getenv("OLLAMA_MAX_CONCURRENT_REQUESTS", "1"))
    ollama_timeout_seconds: int = int(os.getenv("OLLAMA_TIMEOUT_SECONDS", "180"))
    ollama_connect_timeout_seconds: int = int(os.getenv("OLLAMA_CONNECT_TIMEOUT_SECONDS", "10"))
    ollama_keep_alive: str = os.getenv("OLLAMA_KEEP_ALIVE", "5m")
    ollama_code_model: str | None = os.getenv("OLLAMA_CODE_MODEL")
    ollama_review_model: str | None = os.getenv("OLLAMA_REVIEW_MODEL")
    ollama_analysis_model: str | None = os.getenv("OLLAMA_ANALYSIS_MODEL")

    # Task-Specific Provider Routing Configuration
    ai_repository_provider: str = os.getenv("AI_REPOSITORY_PROVIDER", "ollama")
    ai_generation_provider: str = os.getenv("AI_GENERATION_PROVIDER", "ollama")
    ai_correction_provider: str = os.getenv("AI_CORRECTION_PROVIDER", "ollama")
    ai_security_analysis_provider: str = os.getenv("AI_SECURITY_ANALYSIS_PROVIDER", "gemini")
    ai_remediation_planning_provider: str = os.getenv("AI_REMEDIATION_PLANNING_PROVIDER", "ollama")
    ai_security_review_provider: str = os.getenv("AI_SECURITY_REVIEW_PROVIDER", "gemini")
    ai_functional_review_provider: str = os.getenv("AI_FUNCTIONAL_REVIEW_PROVIDER", "gemini")
    ai_compatibility_review_provider: str = os.getenv("AI_COMPATIBILITY_REVIEW_PROVIDER", "ollama")
    ai_code_quality_review_provider: str = os.getenv("AI_CODE_QUALITY_REVIEW_PROVIDER", "ollama")
    ai_test_quality_review_provider: str = os.getenv("AI_TEST_QUALITY_REVIEW_PROVIDER", "gemini")
    ai_verification_feedback_provider: str = os.getenv("AI_VERIFICATION_FEEDBACK_PROVIDER", "ollama")
    
    # Google Gemini API configuration
    gemini_api_key: str | None = os.getenv("GEMINI_API_KEY")
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash")
    gemini_timeout_seconds: int = int(os.getenv("GEMINI_TIMEOUT_SECONDS", "30"))
    gemini_max_retries: int = int(os.getenv("GEMINI_MAX_RETRIES", "3"))
    
    # Optional other providers
    openai_api_key: str | None = os.getenv("OPENAI_API_KEY")
    anthropic_api_key: str | None = os.getenv("ANTHROPIC_API_KEY")
    openai_model: str = os.getenv("OPENAI_MODEL", "gpt-4o")
    anthropic_model: str = os.getenv("ANTHROPIC_MODEL", "claude-3-5-sonnet-20241022")
    
    # Database & Persistence
    database_url: str = os.getenv("DATABASE_URL", "sqlite:///./ragent.db")
    database_echo: bool = os.getenv("DATABASE_ECHO", "false").lower() in ("true", "1", "yes")
    workflow_retention_days: int = int(os.getenv("WORKFLOW_RETENTION_DAYS", "30"))

    # Security & API Protection
    ragent_api_key: str | None = os.getenv("RAGENT_API_KEY")
    cors_allowed_origins: list[str] = [
        x.strip() for x in os.getenv(
            "CORS_ALLOWED_ORIGINS",
            "http://localhost:3000,http://localhost:5173,http://localhost:8080,http://localhost:8081"
        ).split(",") if x.strip()
    ]
    max_request_size_bytes: int = int(os.getenv("MAX_REQUEST_SIZE_BYTES", "10485760"))  # 10 MB

    # Server integration
    jqube_server_url: str = os.getenv("JQUBE_SERVER_URL", "http://localhost:8081")

    # Context Engine configuration
    context_max_files: int = int(os.getenv("CONTEXT_MAX_FILES", "2000"))
    context_max_file_size_bytes: int = int(os.getenv("CONTEXT_MAX_FILE_SIZE_BYTES", "512000"))  # 500 KB
    context_max_depth: int = int(os.getenv("CONTEXT_MAX_DEPTH", "15"))
    context_max_total_bytes: int = int(os.getenv("CONTEXT_MAX_TOTAL_BYTES", "52428800"))  # 50 MB
    context_default_token_budget: int = int(os.getenv("CONTEXT_DEFAULT_TOKEN_BUDGET", "8000"))
    context_cache_ttl_seconds: int = int(os.getenv("CONTEXT_CACHE_TTL_SECONDS", "3600"))
    allowed_workspace_roots: list[str] = [
        os.getenv("ALLOWED_WORKSPACE_ROOT", "C:/Project"),
        "C:/Project/JQube-workspaces/sources",
        "C:/Project/JQube-workspaces",
        "/app/workspace/sources",
        "/tmp",
        "C:/tmp",
        os.path.realpath(os.environ.get("TEMP", os.environ.get("TMP", "/tmp"))),
        os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    ]

settings = Settings()
