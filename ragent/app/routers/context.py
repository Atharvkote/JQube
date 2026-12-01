from fastapi import APIRouter, HTTPException, Depends
from ..context.engine import RepositoryContextEngine
from ..context.security import SecurityError
from ..schemas.context import (
    InspectRequest, IndexRequest, IndexResponse,
    FileContextRequest, FileContextResponse,
    SymbolSearchRequest, SymbolSearchResponse,
    VulnerabilityContextRequest, VulnerabilityContextResponse,
    InvalidateRequest, InvalidateResponse
)
from ..context.models import ProjectOverview

router = APIRouter(prefix="/api/v1/context", tags=["Repository Context Engine"])

@router.post("/inspect", response_model=ProjectOverview)
async def inspect_repository(req: InspectRequest):
    try:
        return RepositoryContextEngine.inspect_repository(req.workspace_path)
    except SecurityError as se:
        raise HTTPException(status_code=400, detail=str(se))
    except (FileNotFoundError, NotADirectoryError) as fe:
        raise HTTPException(status_code=404, detail=str(fe))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Repository inspection failed: {str(e)}")

@router.post("/index", response_model=IndexResponse)
async def index_repository(req: IndexRequest):
    try:
        snapshot = RepositoryContextEngine.index_repository(
            workspace_path=req.workspace_path,
            force_reindex=req.force_reindex,
            commit_sha=req.commit_sha,
            repository_id=req.repository_id
        )
        return IndexResponse(
            workspace_path=str(snapshot.workspace_path).replace("\\", "/"),
            commit_sha=snapshot.commit_sha,
            repository_id=snapshot.repository_id,
            status=snapshot.status,
            total_files=len(snapshot.nodes),
            total_size_bytes=sum(n.size_bytes for n in snapshot.nodes),
            symbols_count=len(snapshot.symbol_index.symbols_by_id),
            relations_count=len(snapshot.symbol_index.cross_file_relations),
            primary_language=snapshot.overview.primary_language if snapshot.overview else None,
            languages=[l.model_dump() for l in (snapshot.overview.languages if snapshot.overview else [])],
            frameworks=[f.model_dump() for f in (snapshot.overview.frameworks if snapshot.overview else [])],
            build_systems=[b.model_dump() for b in (snapshot.overview.build_systems if snapshot.overview else [])],
            indexed_at=snapshot.indexed_at
        )
    except SecurityError as se:
        raise HTTPException(status_code=400, detail=str(se))
    except (FileNotFoundError, NotADirectoryError) as fe:
        raise HTTPException(status_code=404, detail=str(fe))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Repository indexing failed: {str(e)}")

@router.post("/overview", response_model=ProjectOverview)
async def get_overview(req: InspectRequest):
    try:
        return RepositoryContextEngine.get_overview(req.workspace_path)
    except SecurityError as se:
        raise HTTPException(status_code=400, detail=str(se))
    except (FileNotFoundError, NotADirectoryError) as fe:
        raise HTTPException(status_code=404, detail=str(fe))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Repository overview retrieval failed: {str(e)}")

@router.post("/file", response_model=FileContextResponse)
async def get_file_context(req: FileContextRequest):
    try:
        res = RepositoryContextEngine.get_file_context(
            workspace_path=req.workspace_path,
            file_path=req.file_path,
            start_line=req.start_line,
            end_line=req.end_line
        )
        return FileContextResponse(**res)
    except SecurityError as se:
        raise HTTPException(status_code=400, detail=str(se))
    except FileNotFoundError as fe:
        raise HTTPException(status_code=404, detail=str(fe))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"File context retrieval failed: {str(e)}")

@router.post("/symbols", response_model=SymbolSearchResponse)
async def get_symbols(req: SymbolSearchRequest):
    try:
        symbols = RepositoryContextEngine.get_symbol_context(req.workspace_path, req.symbol_name)
        return SymbolSearchResponse(
            symbol_name=req.symbol_name,
            matches_count=len(symbols),
            symbols=symbols
        )
    except SecurityError as se:
        raise HTTPException(status_code=400, detail=str(se))
    except (FileNotFoundError, NotADirectoryError) as fe:
        raise HTTPException(status_code=404, detail=str(fe))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Symbol search failed: {str(e)}")

@router.post("/vulnerability", response_model=VulnerabilityContextResponse)
async def get_vulnerability_context(req: VulnerabilityContextRequest):
    try:
        finding_dict = req.finding.model_dump()
        budget_dict = req.budget.model_dump() if req.budget else None
        res = RepositoryContextEngine.get_vulnerability_context(
            workspace_path=req.workspace_path,
            finding=finding_dict,
            budget_config=budget_dict
        )
        return VulnerabilityContextResponse(**res)
    except SecurityError as se:
        raise HTTPException(status_code=400, detail=str(se))
    except (FileNotFoundError, NotADirectoryError) as fe:
        raise HTTPException(status_code=404, detail=str(fe))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Vulnerability context retrieval failed: {str(e)}")

@router.post("/invalidate", response_model=InvalidateResponse)
async def invalidate_context(req: InvalidateRequest):
    invalidated = RepositoryContextEngine.invalidate_cache(req.workspace_path)
    return InvalidateResponse(
        workspace_path=req.workspace_path,
        invalidated=invalidated,
        status="INVALIDATED" if invalidated else "NOT_FOUND_OR_UNCHANGED"
    )
