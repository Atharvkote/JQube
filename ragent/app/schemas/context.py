from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field
from ..context.models import (
    ProjectOverview, SymbolRecord, RetrievedContextItem,
    ContextBudgetReport, DependencyItem, ConfigurationItem
)
from .analysis import FindingContext

class InspectRequest(BaseModel):
    workspace_path: str = Field(..., description="Absolute path to repository workspace")

class IndexRequest(BaseModel):
    workspace_path: str = Field(..., description="Absolute path to repository workspace")
    force_reindex: bool = Field(default=False, description="Whether to bypass cache and reindex")
    commit_sha: Optional[str] = Field(default=None, description="Expected repository commit SHA")
    repository_id: Optional[str] = Field(default=None, description="Identifier for repository")

class IndexResponse(BaseModel):
    workspace_path: str
    commit_sha: Optional[str] = None
    repository_id: Optional[str] = None
    status: str = "COMPLETED"
    total_files: int
    total_size_bytes: int
    symbols_count: int
    relations_count: int
    primary_language: Optional[str] = None
    languages: List[Dict[str, Any]] = Field(default_factory=list)
    frameworks: List[Dict[str, Any]] = Field(default_factory=list)
    build_systems: List[Dict[str, Any]] = Field(default_factory=list)
    indexed_at: str

class FileContextRequest(BaseModel):
    workspace_path: str
    file_path: str
    start_line: Optional[int] = None
    end_line: Optional[int] = None

class FileContextResponse(BaseModel):
    file_path: str
    start_line: int
    end_line: int
    total_lines: int
    content: Optional[str] = None
    is_binary_or_secret: bool = False
    symbols: List[Dict[str, Any]] = Field(default_factory=list)
    related_files: List[Dict[str, Any]] = Field(default_factory=list)

class SymbolSearchRequest(BaseModel):
    workspace_path: str
    symbol_name: str

class SymbolSearchResponse(BaseModel):
    symbol_name: str
    matches_count: int
    symbols: List[SymbolRecord]

class ContextBudgetConfig(BaseModel):
    max_tokens: int = Field(default=8000, ge=500, le=64000)
    max_files: int = Field(default=10, ge=1, le=50)
    max_lines_per_file: int = Field(default=200, ge=10, le=1000)

class VulnerabilityContextRequest(BaseModel):
    workspace_path: str
    finding: FindingContext
    budget: Optional[ContextBudgetConfig] = None

class VulnerabilityContextResponse(BaseModel):
    repository: Dict[str, Any]
    findingContext: Dict[str, Any]
    retrievedItems: List[RetrievedContextItem]
    dependencies: List[DependencyItem] = Field(default_factory=list)
    configurations: List[ConfigurationItem] = Field(default_factory=list)
    contextBudget: ContextBudgetReport
    integrity: Dict[str, Any]

class InvalidateRequest(BaseModel):
    workspace_path: str

class InvalidateResponse(BaseModel):
    workspace_path: str
    invalidated: bool
    status: str
