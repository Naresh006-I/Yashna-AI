"""AI Decision Support Assistant and Smart Map network endpoints."""

from fastapi import APIRouter, HTTPException, Query

from app.schemas.requests import AssistantChatRequest
from app.services.intelligence_service import intelligence_service

assistant_router = APIRouter(prefix="/assistant", tags=["AI Decision Support"])
map_router = APIRouter(prefix="/map", tags=["Geospatial Network"])


@assistant_router.post("/chat")
def chat_with_assistant(req: AssistantChatRequest):
    """Answer natural-language logistics questions using live ML predictions and graph queries."""
    if intelligence_service.assistant is None:
        raise HTTPException(status_code=503, detail="AI Assistant not initialized")
    alerts = intelligence_service.list_alerts()
    return intelligence_service.assistant.answer(
        message=req.message,
        nodes=intelligence_service.nodes,
        edges=intelligence_service.edges,
        districts=intelligence_service.districts,
        active_alerts=alerts,
    )


@assistant_router.get("/suggestions")
def get_assistant_suggestions():
    """Return curated NER logistics decision support prompts."""
    return {
        "suggestions": [
            "What is the safest route from Guwahati to Tawang?",
            "Which districts currently have low accessibility?",
            "Suggest an alternative route from Silchar to Aizawl due to heavy rainfall.",
            "Which logistics routes have the highest disruption risk?",
            "What disruptions are active right now in Assam and Meghalaya?",
            "Give me a logistics summary for Arunachal Pradesh.",
            "What AI/ML models power Nexus AI?",
        ]
    }


@map_router.get("/network")
def get_gis_network(scenario: str = Query("normal", pattern="^(normal|monsoon|severe_storm)$")):
    """Return full GIS network nodes, ML-scored road corridors, and active alerts for Leaflet map."""
    return intelligence_service.get_network_snapshot(scenario=scenario)
