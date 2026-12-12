"""Real-time disruption alert monitoring, incident reporting, and resolution endpoints."""

from fastapi import APIRouter, HTTPException, Query

from app.schemas.requests import AlertCreateRequest
from app.services.intelligence_service import intelligence_service

router = APIRouter(prefix="/alerts", tags=["Disruption Alerts"])


@router.get("")
def list_alerts(include_resolved: bool = Query(False)):
    """List active (or all) disruption alerts."""
    alerts = intelligence_service.list_alerts(include_resolved=include_resolved)
    return {"count": len(alerts), "alerts": alerts}


@router.post("")
def report_disruption(req: AlertCreateRequest):
    """Create a new disruption alert that dynamically updates ML route costs."""
    return intelligence_service.create_alert(req.model_dump())


@router.patch("/{alert_id}/resolve")
def resolve_disruption(alert_id: str):
    """Mark an active disruption alert as resolved."""
    ok = intelligence_service.resolve_alert(alert_id)
    if not ok:
        raise HTTPException(status_code=404, detail=f"Alert '{alert_id}' not found")
    return {"status": "resolved", "id": alert_id}


@router.post("/reset")
def reset_disruptions():
    """Reset disruption feed to initial baseline telemetry."""
    alerts = intelligence_service.reset_alerts()
    return {"status": "reset", "count": len(alerts), "alerts": alerts}
