"""
Accessibility Intelligence Engine (NetworkX Graph Topology + LightGBM + GMM + SHAP).

Computes district-level Accessibility Scores (0-100) aligned with the 6 README pillars:
1. Road connectivity
2. Travel time to regional hubs
3. Terrain difficulty
4. Weather & monsoon impact
5. Proximity to major multimodal transport hubs
6. Availability of alternative routes (graph redundancy)
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict, List, Optional

import joblib
import networkx as nx
import numpy as np
import pandas as pd
from lightgbm import LGBMRegressor
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.mixture import GaussianMixture
from sklearn.preprocessing import StandardScaler

ACC_FEATURES = [
    "road_density_km_100sqkm",
    "paved_ratio",
    "terrain_ruggedness",
    "avg_monsoon_disruption_days",
    "nearest_hub_time_min",
    "alt_route_redundancy",
    "has_rail_or_air",
    "medical_hub_access_min",
]

ACC_FEATURE_LABELS = {
    "road_density_km_100sqkm": "Road Network Density",
    "paved_ratio": "All-Weather Paved Ratio",
    "terrain_ruggedness": "Terrain Ruggedness Index",
    "avg_monsoon_disruption_days": "Monsoon Disruption Exposure",
    "nearest_hub_time_min": "Travel Time to Tier-1 Hub",
    "alt_route_redundancy": "Alternative Route Redundancy",
    "has_rail_or_air": "Multimodal Rail/Air Access",
    "medical_hub_access_min": "Emergency Hub Reachability",
}


class AccessibilityAnalyzer:
    """Computes ML-backed Accessibility Scores, cluster tiers, and upgrade simulations."""

    def __init__(self, artifacts_dir: Path) -> None:
        self.artifacts_dir = Path(artifacts_dir)
        self.artifacts_dir.mkdir(parents=True, exist_ok=True)
        self.model_path = self.artifacts_dir / "accessibility_lgb.joblib"
        self.gmm_path = self.artifacts_dir / "accessibility_gmm.joblib"
        self.scaler_path = self.artifacts_dir / "accessibility_scaler.joblib"
        self.metrics_path = self.artifacts_dir / "accessibility_metrics.json"

        self.model: Optional[LGBMRegressor] = None
        self.gmm: Optional[GaussianMixture] = None
        self.scaler: Optional[StandardScaler] = None
        self.metrics: Dict[str, Any] = {}

    @staticmethod
    def _build_base_graph(nodes: List[Dict[str, Any]], edges: List[Dict[str, Any]]) -> nx.Graph:
        G = nx.Graph()
        for n in nodes:
            G.add_node(n["id"], **n)
        for e in edges:
            travel_min = (e["distance_km"] / max(e["base_speed_kmh"], 15)) * 60.0 + e["toll_delay_min"]
            G.add_edge(e["source"], e["target"], travel_min=travel_min, **e)
        return G

    @staticmethod
    def _extract_graph_features(
        nodes: List[Dict[str, Any]],
        edges: List[Dict[str, Any]],
        districts: List[Dict[str, Any]],
    ) -> pd.DataFrame:
        G = AccessibilityAnalyzer._build_base_graph(nodes, edges)
        node_map = {n["id"]: n for n in nodes}
        tier1_ids = [n["id"] for n in nodes if n["hub_tier"] == 1]
        betweenness = nx.betweenness_centrality(G, weight="travel_min")

        rows: List[Dict[str, Any]] = []
        for d in districts:
            hub_id = d["hub_id"]
            node = node_map[hub_id]
            # Shortest travel time to nearest Tier-1 hub
            hub_times = []
            for t1 in tier1_ids:
                try:
                    hub_times.append(nx.shortest_path_length(G, hub_id, t1, weight="travel_min"))
                except nx.NetworkXNoPath:
                    pass
            nearest_hub_time = min(hub_times) if hub_times else 360.0

            # Edge-disjoint path redundancy to Guwahati gateway (or degree for Guwahati itself)
            if hub_id == "GUW":
                redundancy = float(G.degree("GUW"))
            else:
                try:
                    redundancy = float(nx.edge_connectivity(G, hub_id, "GUW"))
                except Exception:
                    redundancy = float(max(1, G.degree(hub_id)))

            has_rail_or_air = int(node["has_rail"] or node["has_airport"])

            rows.append(
                {
                    "district": d["district"],
                    "hub_id": hub_id,
                    "hub_name": node["name"],
                    "state": d["state"],
                    "lat": node["lat"],
                    "lon": node["lon"],
                    "elevation_m": node["elevation_m"],
                    "hub_tier": node["hub_tier"],
                    "road_density_km_100sqkm": d["road_density_km_100sqkm"],
                    "paved_ratio": d["paved_ratio"],
                    "terrain_ruggedness": d["terrain_ruggedness"],
                    "avg_monsoon_disruption_days": d["avg_monsoon_disruption_days"],
                    "nearest_hub_time_min": round(float(nearest_hub_time), 1),
                    "alt_route_redundancy": redundancy,
                    "has_rail_or_air": has_rail_or_air,
                    "medical_hub_access_min": d["medical_hub_access_min"],
                    "betweenness_centrality": round(float(betweenness.get(hub_id, 0.0)), 4),
                    "annual_rainfall_mm": d["annual_rainfall_mm"],
                    "population_served": d["population_served"],
                    "nearest_rail_km": d["nearest_rail_km"],
                    "nearest_airport_km": d["nearest_airport_km"],
                    "degree": int(G.degree(hub_id)),
                }
            )
        return pd.DataFrame(rows)

    @staticmethod
    def _compute_reference_score(df_row: pd.Series) -> float:
        """Domain-grounded composite accessibility target for ML training & augmentation."""
        conn_score = min(100.0, (df_row["road_density_km_100sqkm"] / 145.0) * 60.0 + df_row["paved_ratio"] * 40.0)
        time_score = max(10.0, 100.0 - (df_row["nearest_hub_time_min"] / 5.2))
        terrain_score = max(8.0, 100.0 * (1.0 - 0.85 * df_row["terrain_ruggedness"]))
        weather_score = max(10.0, 100.0 - (df_row["avg_monsoon_disruption_days"] * 1.42))
        hub_prox_score = 45.0 + 30.0 * df_row["has_rail_or_air"] + max(0.0, 25.0 - df_row["medical_hub_access_min"] * 0.22)
        redundancy_score = min(100.0, 22.0 + df_row["alt_route_redundancy"] * 22.0)

        composite = (
            0.22 * conn_score
            + 0.20 * time_score
            + 0.16 * terrain_score
            + 0.16 * weather_score
            + 0.14 * hub_prox_score
            + 0.12 * redundancy_score
        )
        return float(np.clip(composite, 14.0, 96.0))

    def ensure_ready(
        self,
        nodes: List[Dict[str, Any]],
        edges: List[Dict[str, Any]],
        districts: List[Dict[str, Any]],
        force_retrain: bool = False,
    ) -> None:
        if (
            not force_retrain
            and self.model_path.exists()
            and self.gmm_path.exists()
            and self.scaler_path.exists()
            and self.metrics_path.exists()
        ):
            self.model = joblib.load(self.model_path)
            self.gmm = joblib.load(self.gmm_path)
            self.scaler = joblib.load(self.scaler_path)
            self.metrics = json.loads(self.metrics_path.read_text(encoding="utf-8"))
            return

        base_df = self._extract_graph_features(nodes, edges, districts)
        self.train(base_df)

    def train(self, base_df: pd.DataFrame) -> Dict[str, Any]:
        """Train LightGBM Accessibility Scorer & Gaussian Mixture Tier Clusterer."""
        rng = np.random.default_rng(7)
        aug_rows: List[Dict[str, Any]] = []
        # Generate perturbed infrastructure scenarios around actual NER districts (960 training samples)
        for _, row in base_df.iterrows():
            for _ in range(30):
                sample = row[ACC_FEATURES].to_dict()
                sample["road_density_km_100sqkm"] = float(np.clip(sample["road_density_km_100sqkm"] * rng.uniform(0.65, 1.35), 15.0, 175.0))
                sample["paved_ratio"] = float(np.clip(sample["paved_ratio"] + rng.normal(0, 0.12), 0.25, 0.99))
                sample["terrain_ruggedness"] = float(np.clip(sample["terrain_ruggedness"] + rng.normal(0, 0.08), 0.05, 0.98))
                sample["avg_monsoon_disruption_days"] = float(np.clip(sample["avg_monsoon_disruption_days"] + rng.normal(0, 8.0), 4.0, 80.0))
                sample["nearest_hub_time_min"] = float(np.clip(sample["nearest_hub_time_min"] * rng.uniform(0.65, 1.35), 0.0, 720.0))
                sample["alt_route_redundancy"] = float(np.clip(sample["alt_route_redundancy"] + rng.integers(-1, 2), 1.0, 6.0))
                sample["medical_hub_access_min"] = float(np.clip(sample["medical_hub_access_min"] * rng.uniform(0.7, 1.3), 10.0, 160.0))
                target = self._compute_reference_score(pd.Series(sample)) + float(rng.normal(0, 1.1))
                sample["target_score"] = float(np.clip(target, 12.0, 98.0))
                aug_rows.append(sample)

        train_df = pd.DataFrame(aug_rows)
        X = train_df[ACC_FEATURES]
        y = train_df["target_score"]

        self.model = LGBMRegressor(
            n_estimators=180,
            max_depth=5,
            learning_rate=0.06,
            num_leaves=24,
            random_state=42,
            verbose=-1,
            n_jobs=2,
        )
        self.model.fit(X, y)
        preds = self.model.predict(X)

        self.scaler = StandardScaler()
        X_scaled = self.scaler.fit_transform(base_df[ACC_FEATURES])
        self.gmm = GaussianMixture(n_components=4, covariance_type="full", random_state=42)
        self.gmm.fit(X_scaled)

        self.metrics = {
            "model": "LightGBM Regressor + Gaussian Mixture Clustering (k=4)",
            "training_scenarios": int(len(train_df)),
            "mae_points": round(float(mean_absolute_error(y, preds)), 2),
            "r2_score": round(float(r2_score(y, preds)), 4),
        }

        joblib.dump(self.model, self.model_path)
        joblib.dump(self.gmm, self.gmm_path)
        joblib.dump(self.scaler, self.scaler_path)
        self.metrics_path.write_text(json.dumps(self.metrics, indent=2), encoding="utf-8")
        return self.metrics

    def _factor_breakdown(self, row: pd.Series, active_alert_count: int = 0) -> Dict[str, int]:
        conn = int(round(np.clip((row["road_density_km_100sqkm"] / 145.0) * 60.0 + row["paved_ratio"] * 40.0, 10, 98)))
        travel_time = int(round(np.clip(100.0 - (row["nearest_hub_time_min"] / 5.2) - active_alert_count * 6, 8, 98)))
        terrain = int(round(np.clip(100.0 * (1.0 - 0.85 * row["terrain_ruggedness"]), 8, 96)))
        weather = int(round(np.clip(100.0 - (row["avg_monsoon_disruption_days"] * 1.42) - active_alert_count * 8, 8, 96)))
        hub_prox = int(round(np.clip(45.0 + 30.0 * row["has_rail_or_air"] + max(0.0, 25.0 - row["medical_hub_access_min"] * 0.22), 15, 99)))
        redundancy = int(round(np.clip(22.0 + row["alt_route_redundancy"] * 22.0, 18, 98)))
        return {
            "road_connectivity": conn,
            "travel_time": travel_time,
            "terrain_ease": terrain,
            "weather_resilience": weather,
            "hub_proximity": hub_prox,
            "alternative_routes": redundancy,
        }

    def score_all_districts(
        self,
        nodes: List[Dict[str, Any]],
        edges: List[Dict[str, Any]],
        districts: List[Dict[str, Any]],
        active_alerts: Optional[List[Dict[str, Any]]] = None,
    ) -> List[Dict[str, Any]]:
        if self.model is None or self.gmm is None or self.scaler is None:
            raise RuntimeError("AccessibilityAnalyzer is not initialized.")

        df = self._extract_graph_features(nodes, edges, districts)
        alerts = active_alerts or []
        edge_to_nodes = {e["id"]: (e["source"], e["target"]) for e in edges}

        # Count active disruptions affecting each hub
        hub_alerts: Dict[str, int] = {}
        for a in alerts:
            eid = a.get("edge_id")
            if eid in edge_to_nodes:
                u, v = edge_to_nodes[eid]
                hub_alerts[u] = hub_alerts.get(u, 0) + 1
                hub_alerts[v] = hub_alerts.get(v, 0) + 1

        X = df[ACC_FEATURES]
        ml_scores = self.model.predict(X)
        shap_matrix = np.asarray(self.model.predict(X, pred_contrib=True))[:, :-1]
        clusters = self.gmm.predict(self.scaler.transform(X))

        # Order cluster labels by cluster mean score so labels are semantically consistent
        cluster_means = {}
        for c in set(clusters):
            cluster_means[c] = float(np.mean([ml_scores[i] for i, cl in enumerate(clusters) if cl == c]))
        ordered_clusters = [c for c, _ in sorted(cluster_means.items(), key=lambda x: x[1])]
        tier_names = [
            "Critically Isolated",
            "Fragile / Monsoon-Vulnerable",
            "Moderate Regional Connectivity",
            "High Multimodal Connectivity",
        ]
        cluster_label_map = {c: tier_names[idx] for idx, c in enumerate(ordered_clusters)}

        results: List[Dict[str, Any]] = []
        for idx, row in df.iterrows():
            alert_cnt = hub_alerts.get(row["hub_id"], 0)
            adjusted_score = int(round(np.clip(float(ml_scores[idx]) - alert_cnt * 4.5, 10, 97)))
            tier = (
                "High" if adjusted_score >= 70 else
                "Moderate" if adjusted_score >= 48 else
                "Low"
            )
            factors = self._factor_breakdown(row, alert_cnt)

            # Top SHAP attributions
            row_shap = shap_matrix[idx]
            shap_list = sorted(
                [
                    {
                        "feature": col,
                        "label": ACC_FEATURE_LABELS.get(col, col),
                        "impact": round(float(val), 2),
                    }
                    for col, val in zip(ACC_FEATURES, row_shap)
                ],
                key=lambda x: abs(x["impact"]),
                reverse=True,
            )[:4]

            # Generate actionable infrastructure recommendation
            weakest_key = min(factors, key=factors.get)
            recommendation_map = {
                "road_connectivity": "Prioritize all-weather blacktopping and 2-lane widening under PMGSY/NHIDCL.",
                "travel_time": "Upgrade key highway bottlenecks or add express bypass to Tier-1 hub.",
                "terrain_ease": "Deploy slope-stabilization gabion walls, rock-bolting, and tunnel bypasses.",
                "weather_resilience": "Install elevated flood-resilient viaducts and real-time landslide early-warning sensors.",
                "hub_proximity": "Establish regional cold-chain micro-depot and feeder air/rail cargo link.",
                "alternative_routes": "Construct secondary inter-district link road to eliminate single-point-of-failure isolation.",
            }

            results.append(
                {
                    "district": row["district"],
                    "hub_id": row["hub_id"],
                    "hub_name": row["hub_name"],
                    "state": row["state"],
                    "lat": row["lat"],
                    "lon": row["lon"],
                    "elevation_m": int(row["elevation_m"]),
                    "accessibility_score": adjusted_score,
                    "tier": tier,
                    "ml_cluster": cluster_label_map.get(int(clusters[idx]), "Regional Hub"),
                    "active_disruptions": alert_cnt,
                    "nearest_hub_time_min": float(row["nearest_hub_time_min"]),
                    "alt_route_redundancy": int(row["alt_route_redundancy"]),
                    "road_density": float(row["road_density_km_100sqkm"]),
                    "paved_ratio": round(float(row["paved_ratio"]) * 100, 1),
                    "monsoon_disruption_days": int(row["avg_monsoon_disruption_days"]),
                    "population_served": int(row["population_served"]),
                    "betweenness_centrality": float(row["betweenness_centrality"]),
                    "factors": factors,
                    "shap_drivers": shap_list,
                    "priority_intervention": recommendation_map[weakest_key],
                }
            )

        results.sort(key=lambda r: r["accessibility_score"])
        return results

    def simulate_intervention(
        self,
        district_record: Dict[str, Any],
        road_density_boost_pct: float = 0.0,
        paved_ratio_target: Optional[float] = None,
        monsoon_days_reduction_pct: float = 0.0,
        hub_time_reduction_pct: float = 0.0,
        extra_alt_routes: int = 0,
    ) -> Dict[str, Any]:
        """Simulate infrastructure upgrades on a district using the trained LightGBM model."""
        if self.model is None:
            raise RuntimeError("AccessibilityAnalyzer is not initialized.")

        orig_row = {
            "road_density_km_100sqkm": district_record["road_density"],
            "paved_ratio": district_record["paved_ratio"] / 100.0,
            "terrain_ruggedness": max(0.08, 1.0 - district_record["factors"]["terrain_ease"] / 100.0) / 0.85,
            "avg_monsoon_disruption_days": float(district_record["monsoon_disruption_days"]),
            "nearest_hub_time_min": float(district_record["nearest_hub_time_min"]),
            "alt_route_redundancy": float(district_record["alt_route_redundancy"]),
            "has_rail_or_air": 1 if district_record["factors"]["hub_proximity"] >= 70 else 0,
            "medical_hub_access_min": max(15.0, (100.0 - district_record["factors"]["hub_proximity"]) * 1.4),
        }

        sim_row = dict(orig_row)
        sim_row["road_density_km_100sqkm"] = min(175.0, orig_row["road_density_km_100sqkm"] * (1.0 + road_density_boost_pct / 100.0))
        if paved_ratio_target is not None:
            sim_row["paved_ratio"] = max(orig_row["paved_ratio"], min(0.99, paved_ratio_target / 100.0))
        sim_row["avg_monsoon_disruption_days"] = max(4.0, orig_row["avg_monsoon_disruption_days"] * (1.0 - monsoon_days_reduction_pct / 100.0))
        sim_row["nearest_hub_time_min"] = max(0.0, orig_row["nearest_hub_time_min"] * (1.0 - hub_time_reduction_pct / 100.0))
        sim_row["alt_route_redundancy"] = min(6.0, orig_row["alt_route_redundancy"] + extra_alt_routes)

        baseline_pred = float(self.model.predict(pd.DataFrame([orig_row])[ACC_FEATURES])[0])
        sim_pred = float(self.model.predict(pd.DataFrame([sim_row])[ACC_FEATURES])[0])
        delta = round(sim_pred - baseline_pred, 1)

        current_score = district_record["accessibility_score"]
        projected_score = int(round(np.clip(current_score + delta, 10, 98)))

        return {
            "district": district_record["district"],
            "state": district_record["state"],
            "current_score": current_score,
            "projected_score": projected_score,
            "score_gain": round(projected_score - current_score, 1),
            "new_tier": "High" if projected_score >= 70 else "Moderate" if projected_score >= 48 else "Low",
        }
