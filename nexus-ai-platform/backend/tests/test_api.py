"""End-to-end API and ML engine verification suite."""

import sys
from pathlib import Path

from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.main import app


def run_smoke_tests() -> None:
    with TestClient(app) as client:
        r = client.get("/api/v1/health")
        assert r.status_code == 200, r.text
        assert r.json()["nodes_loaded"] == 32

        r = client.get("/api/v1/analytics/dashboard")
        assert r.status_code == 200, r.text
        dash = r.json()
        assert dash["kpis"]["routes_monitored"] == 48
        assert len(dash["high_risk_routes"]) > 0

        r = client.post(
            "/api/v1/routes/optimize",
            json={"origin": "Guwahati", "destination": "Tawang", "mode": "safest", "scenario": "monsoon"},
        )
        assert r.status_code == 200, r.text
        opt = r.json()
        assert opt["primary_route"]["total_distance_km"] > 300
        assert len(opt["primary_route"]["shap_drivers"]) > 0

        r = client.post(
            "/api/v1/routes/vrp",
            json={"depot": "Guwahati", "stops": ["Shillong", "Silchar", "Dimapur", "Kohima"], "scenario": "normal"},
        )
        assert r.status_code == 200, r.text
        vrp = r.json()
        assert len(vrp["visit_sequence"]) == 6

        r = client.get("/api/v1/accessibility/scores")
        assert r.status_code == 200, r.text
        acc = r.json()
        assert acc["count"] == 32

        r = client.post(
            "/api/v1/accessibility/simulate",
            json={"district": "Tawang", "road_density_boost_pct": 30, "paved_ratio_target": 75, "extra_alt_routes": 1},
        )
        assert r.status_code == 200, r.text
        sim = r.json()
        assert sim["projected_score"] >= sim["current_score"]

        r = client.post(
            "/api/v1/assistant/chat",
            json={"message": "What is the safest route from Guwahati to Tawang?"},
        )
        assert r.status_code == 200, r.text
        chat = r.json()
        assert "Tawang" in chat["reply"]

        r = client.get("/api/v1/map/network")
        assert r.status_code == 200, r.text
        assert len(r.json()["edges"]) == 48

        r = client.get("/api/v1/analytics/models")
        assert r.status_code == 200, r.text
        assert "disruption_classifier" in r.json()["risk_and_delay"]

        print("ALL BACKEND + ML ENGINE SMOKE TESTS PASSED!")


if __name__ == "__main__":
    run_smoke_tests()
