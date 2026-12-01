from enum import Enum
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field

class FileCategory(str, Enum):
    SOURCE = "source"
    TEST = "test"
    CONFIGURATION = "configuration"
    DEPENDENCY_METADATA = "dependency_metadata"
    DOCUMENTATION = "documentation"
    GENERATED = "generated"
    SECRET = "secret"
    UNKNOWN = "unknown"

class SymbolType(str, Enum):
    CLASS = "CLASS"
    INTERFACE = "INTERFACE"
    RECORD = "RECORD"
    ENUM = "ENUM"
    FUNCTION = "FUNCTION"
    METHOD = "METHOD"
    VARIABLE = "VARIABLE"
    TYPE_ALIAS = "TYPE_ALIAS"

class RelationType(str, Enum):
    EXPLICIT_IMPORT = "EXPLICIT_IMPORT"
    METHOD_CALL = "METHOD_CALL"
    INHERITANCE = "INHERITANCE"
    TEST_RELATION = "TEST_RELATION"
    DEPENDENCY_REFERENCE = "DEPENDENCY_REFERENCE"
    CONFIG_REFERENCE = "CONFIG_REFERENCE"

class ContextItemRelevance(str, Enum):
    DIRECT_VULNERABILITY = "DIRECT_VULNERABILITY"
    CONTAINING_SYMBOL = "CONTAINING_SYMBOL"
    CROSS_FILE_REFERENCE = "CROSS_FILE_REFERENCE"
    RELATED_TEST = "RELATED_TEST"
    RELEVANT_CONFIG = "RELEVANT_CONFIG"
    DEPENDENCY_MANIFEST = "DEPENDENCY_MANIFEST"

class FileNode(BaseModel):
    relative_path: str
    file_name: str
    extension: str
    size_bytes: int
    category: FileCategory
    language: Optional[str] = None
    content_hash: Optional[str] = None
    is_binary: bool = False
    is_secret: bool = False
    line_count: Optional[int] = None

class LanguageEvidence(BaseModel):
    language: str
    file_count: int
    percentage: float
    evidence_files: List[str] = Field(default_factory=list)

class FrameworkEvidence(BaseModel):
    name: str
    ecosystem: str
    evidence_type: str  # 'DEPENDENCY', 'CONFIG', 'SOURCE_IMPORT', 'DIRECTORY_CONVENTION'
    evidence_file: str
    confidence: str  # 'CONFIRMED', 'HIGH', 'MEDIUM', 'LOW'
    details: Optional[str] = None

class BuildSystemEvidence(BaseModel):
    name: str
    build_file: str
    package_manager: Optional[str] = None

class DependencyItem(BaseModel):
    name: str
    version: Optional[str] = None
    scope: Optional[str] = "production"
    ecosystem: str
    manifest_file: str

class ConfigurationItem(BaseModel):
    file_path: str
    format: str  # 'yaml', 'properties', 'json', 'toml', 'env_template'
    is_security_related: bool = False
    declared_keys: List[str] = Field(default_factory=list)
    env_var_references: List[str] = Field(default_factory=list)

class SymbolRecord(BaseModel):
    symbol_id: str
    name: str
    symbol_type: SymbolType
    file_path: str
    start_line: int
    end_line: int
    parent_symbol: Optional[str] = None
    docstring: Optional[str] = None
    imported_dependencies: List[str] = Field(default_factory=list)
    extracted_references: List[str] = Field(default_factory=list)
    modifiers: List[str] = Field(default_factory=list)
    annotations: List[str] = Field(default_factory=list)

class CrossFileRelation(BaseModel):
    source_file: str
    target_file: str
    relation_type: RelationType
    symbol_name: Optional[str] = None
    confidence: float = 1.0  # 0.0 - 1.0
    reason: str

class RetrievedContextItem(BaseModel):
    file_path: str
    relevance: ContextItemRelevance
    score: float
    reason: str
    excerpt_type: str  # 'COMPLETE_SOURCE', 'PARTIAL_SOURCE', 'METADATA_ONLY'
    content: Optional[str] = None
    start_line: Optional[int] = None
    end_line: Optional[int] = None
    containing_symbol: Optional[str] = None
    symbols_present: List[str] = Field(default_factory=list)
    estimated_tokens: int = 0

class ProjectOverview(BaseModel):
    repository_id: Optional[str] = None
    workspace_path: str
    commit_sha: Optional[str] = None
    primary_language: Optional[str] = None
    languages: List[LanguageEvidence] = Field(default_factory=list)
    frameworks: List[FrameworkEvidence] = Field(default_factory=list)
    build_systems: List[BuildSystemEvidence] = Field(default_factory=list)
    total_files: int = 0
    total_size_bytes: int = 0
    directories_count: int = 0
    manifest_files: List[str] = Field(default_factory=list)
    test_directories: List[str] = Field(default_factory=list)

class ContextBudgetReport(BaseModel):
    total_estimated_tokens: int
    token_budget_limit: int
    token_estimation_method: str = "heuristic_4_chars_per_token"
    truncated: bool = False
    files_included: int = 0
    files_omitted: int = 0
    omitted_files: List[str] = Field(default_factory=list)
    excerpts_by_type: Dict[str, int] = Field(default_factory=dict)

# ---------------------------------------------------------------------------
# Phase 2: Repository Knowledge Graph & Fingerprint Models
# ---------------------------------------------------------------------------

class GraphNodeType(str, Enum):
    FILE = "FILE"
    CLASS = "CLASS"
    METHOD = "METHOD"
    FUNCTION = "FUNCTION"
    ENDPOINT = "ENDPOINT"
    DATABASE_QUERY = "DATABASE_QUERY"
    CONFIG = "CONFIG"
    MIDDLEWARE = "MIDDLEWARE"
    AUTH_CONTROL = "AUTH_CONTROL"
    EXTERNAL_SERVICE = "EXTERNAL_SERVICE"
    INFRASTRUCTURE = "INFRASTRUCTURE"
    TEST = "TEST"

class GraphEdgeType(str, Enum):
    IMPORTS = "IMPORTS"
    CALLS = "CALLS"
    DEFINES_ENDPOINT = "DEFINES_ENDPOINT"
    QUERIES_DB = "QUERIES_DB"
    CONFIGURES = "CONFIGURES"
    AUTHENTICATES = "AUTHENTICATES"
    AUTHORIZES = "AUTHORIZES"
    TESTS = "TESTS"
    DEPENDS_ON = "DEPENDS_ON"

class GraphNode(BaseModel):
    node_id: str
    name: str
    node_type: GraphNodeType
    file_path: str
    line_number: Optional[int] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)

class GraphEdge(BaseModel):
    source_id: str
    target_id: str
    edge_type: GraphEdgeType
    weight: float = 1.0
    metadata: Dict[str, Any] = Field(default_factory=dict)

class RepositoryFingerprint(BaseModel):
    repository_id: Optional[str] = None
    workspace_path: str
    commit_sha: Optional[str] = "HEAD"
    languages: Dict[str, float] = Field(default_factory=dict)
    frameworks: List[str] = Field(default_factory=list)
    build_systems: List[str] = Field(default_factory=list)
    dependency_managers: List[str] = Field(default_factory=list)
    application_entry_points: List[str] = Field(default_factory=list)
    security_libraries: List[str] = Field(default_factory=list)
    authentication_strategy: str = "UNKNOWN"
    authorization_strategy: str = "UNKNOWN"
    database_technology: List[str] = Field(default_factory=list)
    deployment_configuration: List[str] = Field(default_factory=list)
    container_configuration: List[str] = Field(default_factory=list)
    test_frameworks: List[str] = Field(default_factory=list)
    existing_security_controls: List[str] = Field(default_factory=list)
    fingerprint_hash: str = ""
    generated_at: str = ""

