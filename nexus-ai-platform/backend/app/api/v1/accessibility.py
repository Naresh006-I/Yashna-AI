"""District accessibility scoring, bottleneck zones, and infrastructure simulator endpoints."""

from typing import Optional
from fastapi import APIRouter, HTTPException, Query

from app.schemas.requests import AccessibilitySimulateRequest
from app.services.intelligence_service import intelligence_service

router = APIRouter(prefix="/accessibility", tags=["Accessibility Intelligence"])


@router.get("/scores")
def get_accessibility_scores(state: Optional[str] = Query(None)):
    """Return LightGBM + NetworkX accessibility scores across all NER districts."""
    alerts = intelligence_service.list_alerts()
    scores = intelligence_service.accessibility_analyzer.score_all_districts(
        intelligence_service.nodes,
        intelligence_service.edges,
        intelligence_service.districts,
        alerts,
    )
    if state and state.lower() != "all":
        scores = [s for s in scores if s["state"].lower() == state.lower()]
    avg_score = round(sum(s["accessibility_score"] for s in scores) / max(len(scores), 1), 1)
    return {
        "count": len(scores),
        "average_score": avg_score,
        "districts": scores,
    }


@router.get("/low-zones")
def get_low_accessibility_zones(threshold: int = Query(52, ge=20, le=85)):
    """Return districts falling below the accessibility threshold for priority planning."""
    alerts = intelligence_service.list_alerts()
    scores = intelligence_service.accessibility_analyzer.score_all_districts(
        intelligence_service.nodes,
        intelligence_service.edges,
        intelligence_service.districts,
        alerts,
    )
    low = [s for s in scores if s["accessibility_score"] < threshold]
    return {"threshold": threshold, "count": len(low), "zones": low}


@router.get("/scores/{district}")
def get_district_score(district: str):
    """Fetch accessibility profile and SHAP drivers for a specific NER district."""
    alerts = intelligence_service.list_alerts()
    scores = intelligence_service.accessibility_analyzer.score_all_districts(
        intelligence_service.nodes,
        intelligence_service.edges,
        intelligence_service.districts,
        alerts,
    )
    match = next(
        (s for s in scores if s["district"].lower() == district.lower() or s["hub_name"].lower() == district.lower()),
        None,
    )
    if not match:
        raise HTTPException(status_code=404, detail=f"District '{district}' not found")
    return match


@router.post("/simulate")
def simulate_infrastructure_upgrade(req: AccessibilitySimulateRequest):
    """Simulate infrastructure upgrade impact on a district's AI Accessibility Score."""
    alerts = intelligence_service.list_alerts()
    scores = intelligence_service.accessibility_analyzer.score_all_districts(
        intelligence_service.nodes,
        intelligence_service.edges,
        intelligence_service.districts,
        alerts,
    )
    match = next(
        (s for s in scores if s["district"].lower() == req.district.lower() or s["hub_name"].lower() == req.district.lower()),
        None,
    )
    if not match:
        raise HTTPException(status_code=404, detail=f"District '{req.district}' not found")
    return intelligence_service.accessibility_analyzer.simulate_intervention(
        district_record=match,
        road_density_boost_pct=req.road_density_boost_pct,
        paved_ratio_target=req.paved_ratio_target,
        monsoon_days_reduction_pct=req.monsoon_days_reduction_pct,
        hub_time_reduction_pct=req.hub_time_reduction_pct,
        extra_alt_routes=req.extra_alt_routes,
    )
