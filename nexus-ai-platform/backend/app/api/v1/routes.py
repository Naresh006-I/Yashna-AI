"""Route optimization, corridor listing, and Google OR-Tools VRP endpoints."""

from typing import Optional
from fastapi import APIRouter, HTTPException, Query

from app.schemas.requests import RouteOptimizeRequest, VRPRequest
from app.services.intelligence_service import intelligence_service

router = APIRouter(prefix="/routes", tags=["Route Optimization"])


@router.get("/nodes")
def list_hub_nodes():
    """Return all 32 NER logistics hubs and district capitals."""
    return {"nodes": intelligence_service.nodes}


@router.get("")
def list_corridors(scenario: str = Query("normal", pattern="^(normal|monsoon|severe_storm)$")):
    """Return all monitored NER highway corridors with live ML risk and delay predictions."""
    snapshot = intelligence_service.get_network_snapshot(scenario=scenario)
    edges = sorted(snapshot["edges"], key=lambda e: e["risk_score"], reverse=True)
    return {"scenario": scenario, "count": len(edges), "routes": edges}


@router.post("/optimize")
def optimize_route(req: RouteOptimizeRequest):
    """Compute AI-optimal route and distinct alternatives between two NER hubs."""
    if intelligence_service.route_optimizer is None:
        raise HTTPException(status_code=503, detail="Route optimizer not initialized")
    try:
        alerts = intelligence_service.list_alerts()
        return intelligence_service.route_optimizer.optimize_route(
            nodes=intelligence_service.nodes,
            edges=intelligence_service.edges,
            active_alerts=alerts,
            origin=req.origin,
            destination=req.destination,
            mode=req.mode,
            scenario=req.scenario,
            avoid_disruptions=req.avoid_disruptions,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/vrp")
def optimize_fleet_vrp(req: VRPRequest):
    """Solve Multi-Stop Vehicle Routing Problem across NER hubs using Google OR-Tools."""
    if intelligence_service.route_optimizer is None:
        raise HTTPException(status_code=503, detail="Route optimizer not initialized")
    try:
        alerts = intelligence_service.list_alerts()
        return intelligence_service.route_optimizer.optimize_multi_stop_vrp(
            nodes=intelligence_service.nodes,
            edges=intelligence_service.edges,
            active_alerts=alerts,
            depot=req.depot,
            stops=req.stops,
            scenario=req.scenario,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/{corridor_id}")
def get_corridor_by_id(corridor_id: str, scenario: str = "normal"):
    """Fetch a single highway corridor edge by ID."""
    snapshot = intelligence_service.get_network_snapshot(scenario=scenario)
    edge = next((e for e in snapshot["edges"] if e["id"].lower() == corridor_id.lower()), None)
    if not edge:
        raise HTTPException(status_code=404, detail=f"Corridor '{corridor_id}' not found")
    return edge


@router.get("/{corridor_id}/alternatives")
def get_corridor_alternatives(corridor_id: str, scenario: str = "normal"):
    """Compute safe alternative paths between the endpoints of a corridor."""
    edge = intelligence_service.edge_map.get(corridor_id.upper())
    if not edge:
        raise HTTPException(status_code=404, detail=f"Corridor '{corridor_id}' not found")
    alerts = intelligence_service.list_alerts()
    return intelligence_service.route_optimizer.optimize_route(
        nodes=intelligence_service.nodes,
        edges=intelligence_service.edges,
        active_alerts=alerts,
        origin=edge["source"],
        destination=edge["target"],
        mode="safest",
        scenario=scenario,
        avoid_disruptions=True,
    )
