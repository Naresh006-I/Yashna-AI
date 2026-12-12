"""Yashna Ai FastAPI Application Entrypoint (API + Production SPA Host)."""

from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api.v1 import api_router
from app.core.config import FRONTEND_DIST_DIR, settings
from app.services.intelligence_service import intelligence_service


@asynccontextmanager
async def lifespan(app: FastAPI):
    intelligence_service.startup()
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.version,
    description="Smart Logistics & Accessibility Intelligence Platform for North Eastern Region (NER)",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/v1/health", tags=["Health"])
def health_check():
    return {
        "status": "online",
        "service": settings.app_name,
        "version": settings.version,
        "nodes_loaded": len(intelligence_service.nodes),
        "edges_loaded": len(intelligence_service.edges),
        "districts_loaded": len(intelligence_service.districts),
    }


app.include_router(api_router, prefix=settings.api_prefix)


# Serve production React SPA from frontend/dist when built
if FRONTEND_DIST_DIR.exists():
    assets_dir = FRONTEND_DIST_DIR / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found")
        candidate = FRONTEND_DIST_DIR / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST_DIR / "index.html")
