"""Route optimization and VRP request/response schemas."""

from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class RouteOptimizeRequest(BaseModel):
    origin: str = Field(..., min_length=2, description="Origin city name or hub ID")
    destination: str = Field(..., min_length=2, description="Destination city name or hub ID")
    mode: Literal["balanced", "safest", "fastest", "eco"] = "balanced"
    scenario: Literal["normal", "monsoon", "severe_storm"] = "normal"
    avoid_disruptions: bool = True


class VRPRequest(BaseModel):
    depot: str = Field(..., min_length=2)
    stops: List[str] = Field(..., min_length=1)
    scenario: Literal["normal", "monsoon", "severe_storm"] = "normal"


class AccessibilitySimulateRequest(BaseModel):
    district: str
    road_density_boost_pct: float = Field(0.0, ge=0.0, le=100.0)
    paved_ratio_target: Optional[float] = Field(None, ge=30.0, le=99.0)
    monsoon_days_reduction_pct: float = Field(0.0, ge=0.0, le=80.0)
    hub_time_reduction_pct: float = Field(0.0, ge=0.0, le=70.0)
    extra_alt_routes: int = Field(0, ge=0, le=3)


class AlertCreateRequest(BaseModel):
    severity: Literal["critical", "warning", "info"] = "warning"
    title: str = Field(..., min_length=3, max_length=140)
    description: str = Field(..., min_length=5, max_length=600)
    location: str = Field(..., min_length=2)
    state: str = "Assam"
    type: Literal["landslide", "flood", "weather", "construction", "checkpoint", "logistics"] = "landslide"
    edge_id: Optional[str] = None
    delay_minutes: int = Field(60, ge=0, le=600)
    blocked: bool = False
    recommendation: str = "Use AI-recommended detour corridor until clearance."


class AssistantChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1000)
    history: List[dict] = Field(default_factory=list)
