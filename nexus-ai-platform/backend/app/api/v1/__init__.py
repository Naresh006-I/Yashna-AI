"""API v1 router aggregation."""

from fastapi import APIRouter

from app.api.v1.accessibility import router as accessibility_router
from app.api.v1.alerts import router as alerts_router
from app.api.v1.analytics import router as analytics_router
from app.api.v1.assistant_map import assistant_router, map_router
from app.api.v1.routes import router as routes_router

api_router = APIRouter()
api_router.include_router(routes_router)
api_router.include_router(accessibility_router)
api_router.include_router(alerts_router)
api_router.include_router(analytics_router)
api_router.include_router(assistant_router)
api_router.include_router(map_router)
