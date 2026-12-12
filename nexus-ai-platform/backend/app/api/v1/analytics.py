"""Analytics, regional connectivity, and AI/ML model diagnostic endpoints."""

import numpy as np
from fastapi import APIRouter, Query

from app.services.intelligence_service import intelligence_service

router = APIRouter(prefix="/analytics", tags=["Analytics & ML Diagnostics"])


@router.get("/dashboard")
def get_dashboard_stats(scenario: str = Query("normal", pattern="^(normal|monsoon|severe_storm)$")):
    """Return live KPI summary, weekly performance, state distribution, and high-risk corridors."""
    return intelligence_service.get_dashboard_analytics(scenario=scenario)


@router.get("/route-efficiency")
def get_route_efficiency(scenario: str = Query("normal", pattern="^(normal|monsoon|severe_storm)$")):
    """Return weekly route efficiency vs disruption curve."""
    data = intelligence_service.get_dashboard_analytics(scenario=scenario)
    return {"scenario": scenario, "trend": data["weekly_trend"]}


@router.get("/disruptions")
def get_disruption_analytics():
    """Return disruption breakdown by hazard type and state."""
    alerts = intelligence_service.list_alerts()
    by_type = {}
    by_severity = {"critical": 0, "warning": 0, "info": 0}
    for a in alerts:
        by_type[a["type"]] = by_type.get(a["type"], 0) + 1
        sev = a["severity"]
        by_severity[sev] = by_severity.get(sev, 0) + 1

    # Also return seasonal disruption exposure across states
    by_state = {}
    for d in intelligence_service.districts:
        by_state.setdefault(d["state"], []).append(d["avg_monsoon_disruption_days"])
    seasonal_exposure = [
        {"state": st, "avg_disruption_days": round(float(np.mean(vals)), 1)}
        for st, vals in sorted(by_state.items(), key=lambda x: np.mean(x[1]), reverse=True)
    ]
    return {
        "by_type": [{"type": k, "count": v} for k, v in by_type.items()],
        "by_severity": by_severity,
        "seasonal_exposure": seasonal_exposure,
    }


@router.get("/connectivity")
def get_regional_connectivity():
    """Return state-level connectivity & accessibility comparison."""
    alerts = intelligence_service.list_alerts()
    scores = intelligence_service.accessibility_analyzer.score_all_districts(
        intelligence_service.nodes,
        intelligence_service.edges,
        intelligence_service.districts,
        alerts,
    )
    grouped = {}
    for s in scores:
        grouped.setdefault(s["state"], []).append(s)

    states_summary = []
    for st, items in grouped.items():
        states_summary.append(
            {
                "state": st,
                "hubs_count": len(items),
                "avg_accessibility": round(float(np.mean([i["accessibility_score"] for i in items])), 1),
                "avg_road_density": round(float(np.mean([i["road_density"] for i in items])), 1),
                "avg_monsoon_days": round(float(np.mean([i["monsoon_disruption_days"] for i in items])), 1),
                "avg_redundancy": round(float(np.mean([i["alt_route_redundancy"] for i in items])), 2),
                "population_served": int(sum(i["population_served"] for i in items)),
            }
        )
    states_summary.sort(key=lambda x: x["avg_accessibility"], reverse=True)
    return {"states": states_summary}


@router.get("/models")
def get_ml_model_diagnostics():
    """Return trained XGBoost, LightGBM, GMM, and OR-Tools performance metrics and SHAP importances."""
    return {
        "risk_and_delay": intelligence_service.risk_predictor.metrics,
        "accessibility": intelligence_service.accessibility_analyzer.metrics,
        "optimization": {
            "path_solver": "NetworkX Yen's K-Shortest Simple Paths (ML-Weighted)",
            "fleet_solver": "Exact Held-Karp DP & 2-Opt Local Search VRP",
            "explainability": "Native C++ TreeSHAP (XGBoost & LightGBM)",
            "nlp_assistant": "TF-IDF Cosine Intent Classifier + Live Knowledge Graph",
        },
    }
