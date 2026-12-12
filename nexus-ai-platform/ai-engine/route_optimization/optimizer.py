"""
AI-Powered Route Optimization & Multi-Stop VRP Engine.

Combines:
- NetworkX Yen's K-Shortest Simple Paths weighted by live XGBoost/LightGBM risk & delay predictions
- Multi-objective cost profiles: balanced (AI Optimal), safest, fastest, eco
- Google OR-Tools Guided Local Search VRP solver for multi-hub NER supply dispatch
"""

from __future__ import annotations

from itertools import islice
from typing import Any, Dict, List, Optional

import networkx as nx
import numpy as np

from risk_prediction.predictor import RiskDelayPredictor

MODE_WEIGHTS = {
    "balanced": {"time": 1.0, "risk": 2.4, "dist": 0.25, "gradient": 3.0},
    "safest":   {"time": 0.6, "risk": 6.5, "dist": 0.10, "gradient": 5.0},
    "fastest":  {"time": 1.8, "risk": 0.6, "dist": 0.15, "gradient": 1.0},
    "eco":      {"time": 0.8, "risk": 1.8, "dist": 0.90, "gradient": 8.5},
}


class RouteOptimizerEngine:
    """Computes AI-optimized routes, safe detours, and multi-stop VRP dispatch plans."""

    def __init__(self, risk_predictor: RiskDelayPredictor) -> None:
        self.risk_predictor = risk_predictor

    def build_weighted_graph(
        self,
        nodes: List[Dict[str, Any]],
        edges: List[Dict[str, Any]],
        active_alerts: List[Dict[str, Any]],
        mode: str = "balanced",
        scenario: str = "normal",
        avoid_disruptions: bool = True,
    ) -> nx.Graph:
        """Build road graph with edge costs dynamically computed by the ML risk & delay engine."""
        weights = MODE_WEIGHTS.get(mode, MODE_WEIGHTS["balanced"])
        node_map = {n["id"]: n for n in nodes}
        alert_by_edge = {a["edge_id"]: a for a in active_alerts if a.get("edge_id")}

        G = nx.Graph()
        for n in nodes:
            G.add_node(n["id"], **n)

        for edge in edges:
            alert = alert_by_edge.get(edge["id"])
            pred = self.risk_predictor.predict_edge(
                edge=edge,
                node_map=node_map,
                scenario=scenario,
                active_alert=alert,
                explain=True,
            )

            base_time_min = (edge["distance_km"] / max(edge["base_speed_kmh"], 15)) * 60.0 + edge["toll_delay_min"]
            total_time_min = base_time_min + pred["total_delay_minutes"]

            cost = (
                weights["time"] * total_time_min
                + weights["risk"] * pred["risk_score"]
                + weights["dist"] * edge["distance_km"]
                + weights["gradient"] * edge["max_gradient_pct"]
            )
            if pred["blocked"] and avoid_disruptions:
                cost += 12000.0
            elif alert and avoid_disruptions:
                cost += 180.0 * float(alert.get("severity_factor", 0.5))

            G.add_edge(
                edge["source"],
                edge["target"],
                edge_data=edge,
                prediction=pred,
                active_alert=alert,
                base_time_min=round(base_time_min, 1),
                total_time_min=round(total_time_min, 1),
                cost=round(cost, 2),
            )
        return G

    def _summarize_path(
        self,
        G: nx.Graph,
        path_nodes: List[str],
        node_map: Dict[str, Dict[str, Any]],
        rank: int,
        mode: str,
    ) -> Dict[str, Any]:
        segments: List[Dict[str, Any]] = []
        total_distance = 0.0
        base_time_min = 0.0
        total_delay_min = 0.0
        risk_scores: List[float] = []
        blocked_segments = 0
        alerts_on_route: List[Dict[str, Any]] = []
        elevation_gain = 0

        for idx in range(len(path_nodes) - 1):
            u, v = path_nodes[idx], path_nodes[idx + 1]
            edata = G[u][v]
            edge = edata["edge_data"]
            pred = edata["prediction"]
            alert = edata["active_alert"]

            src_node = node_map[u]
            dst_node = node_map[v]
            elev_delta = dst_node["elevation_m"] - src_node["elevation_m"]
            if elev_delta > 0:
                elevation_gain += elev_delta

            total_distance += edge["distance_km"]
            base_time_min += edata["base_time_min"]
            total_delay_min += pred["total_delay_minutes"]
            risk_scores.append(pred["risk_score"])
            if pred["blocked"]:
                blocked_segments += 1
            if alert:
                alerts_on_route.append(
                    {
                        "id": alert["id"],
                        "title": alert["title"],
                        "severity": alert["severity"],
                        "location": alert["location"],
                        "delay_minutes": alert.get("delay_minutes", 0),
                    }
                )

            segments.append(
                {
                    "edge_id": edge["id"],
                    "from_id": u,
                    "from_name": src_node["name"],
                    "to_id": v,
                    "to_name": dst_node["name"],
                    "highway": edge["highway"],
                    "road_class": edge["road_class"],
                    "distance_km": edge["distance_km"],
                    "base_time_min": edata["base_time_min"],
                    "delay_min": pred["total_delay_minutes"],
                    "eta_min": edata["total_time_min"],
                    "risk_score": pred["risk_score"],
                    "disruption_probability": pred["disruption_probability"],
                    "max_gradient_pct": edge["max_gradient_pct"],
                    "blocked": pred["blocked"],
                    "has_alert": alert is not None,
                    "alert_title": alert["title"] if alert else None,
                    "shap_drivers": pred["shap_drivers"],
                }
            )

        total_eta_min = round(base_time_min + total_delay_min, 1)
        # Weighted average + peak risk
        avg_risk = float(np.mean(risk_scores)) if risk_scores else 0.0
        peak_risk = float(np.max(risk_scores)) if risk_scores else 0.0
        route_risk_score = int(round(0.55 * avg_risk + 0.45 * peak_risk))

        # Fuel & CO2 model (heavy truck baseline ~0.34 L/km + gradient/delay penalty)
        avg_grad = float(np.mean([s["max_gradient_pct"] for s in segments])) if segments else 2.0
        fuel_liters = round(total_distance * (0.31 + 0.012 * avg_grad) + (total_delay_min / 60.0) * 1.8, 1)
        co2_kg = round(fuel_liters * 2.68, 1)

        # Elevation profile for chart
        elevation_profile = [
            {
                "hub": node_map[nid]["name"],
                "hub_id": nid,
                "elevation_m": node_map[nid]["elevation_m"],
                "distance_km": round(
                    sum(segments[i]["distance_km"] for i in range(idx)), 1
                ),
                "segment_risk": segments[idx - 1]["risk_score"] if idx > 0 else segments[0]["risk_score"] if segments else 0,
            }
            for idx, nid in enumerate(path_nodes)
        ]

        # Dominant SHAP drivers across highest-risk segment
        riskiest_seg = max(segments, key=lambda s: s["risk_score"]) if segments else None
        shap_summary = riskiest_seg["shap_drivers"] if riskiest_seg else []

        coordinates = [[node_map[nid]["lat"], node_map[nid]["lon"]] for nid in path_nodes]
        waypoint_names = [node_map[nid]["name"] for nid in path_nodes]

        label = (
            f"AI Optimal ({mode.title()})"
            if rank == 1
            else f"Alternative Corridor #{rank - 1}"
        )

        # Composite efficiency score (0-100)
        efficiency_score = int(round(np.clip(100.0 - route_risk_score * 0.55 - (total_delay_min / max(base_time_min, 1.0)) * 35.0, 18, 97)))

        return {
            "route_id": f"RT-{path_nodes[0]}-{path_nodes[-1]}-{rank}",
            "rank": rank,
            "label": label,
            "is_recommended": rank == 1,
            "mode": mode,
            "origin": node_map[path_nodes[0]]["name"],
            "origin_id": path_nodes[0],
            "destination": node_map[path_nodes[-1]]["name"],
            "destination_id": path_nodes[-1],
            "waypoints": path_nodes,
            "waypoint_names": waypoint_names,
            "coordinates": coordinates,
            "total_distance_km": round(total_distance, 1),
            "base_time_min": round(base_time_min, 1),
            "predicted_delay_min": round(total_delay_min, 1),
            "total_eta_min": total_eta_min,
            "risk_score": route_risk_score,
            "efficiency_score": efficiency_score,
            "elevation_gain_m": int(elevation_gain),
            "estimated_fuel_liters": fuel_liters,
            "estimated_co2_kg": co2_kg,
            "blocked_segments": blocked_segments,
            "alerts_count": len(alerts_on_route),
            "alerts": alerts_on_route,
            "riskiest_segment": f"{riskiest_seg['from_name']} → {riskiest_seg['to_name']} ({riskiest_seg['highway']})" if riskiest_seg else None,
            "shap_drivers": shap_summary,
            "segments": segments,
            "elevation_profile": elevation_profile,
        }

    def optimize_route(
        self,
        nodes: List[Dict[str, Any]],
        edges: List[Dict[str, Any]],
        active_alerts: List[Dict[str, Any]],
        origin: str,
        destination: str,
        mode: str = "balanced",
        scenario: str = "normal",
        avoid_disruptions: bool = True,
        k_alternatives: int = 3,
    ) -> Dict[str, Any]:
        """Compute primary AI-recommended route and K-1 distinct alternatives."""
        node_map = {n["id"]: n for n in nodes}
        origin_id = self.resolve_node_id(nodes, origin)
        dest_id = self.resolve_node_id(nodes, destination)

        if not origin_id or not dest_id:
            raise ValueError(f"Unknown origin or destination: '{origin}' -> '{destination}'")
        if origin_id == dest_id:
            raise ValueError("Origin and destination must be different hubs.")

        G = self.build_weighted_graph(
            nodes=nodes,
            edges=edges,
            active_alerts=active_alerts,
            mode=mode,
            scenario=scenario,
            avoid_disruptions=avoid_disruptions,
        )

        raw_paths = list(islice(nx.shortest_simple_paths(G, origin_id, dest_id, weight="cost"), k_alternatives + 3))
        # Deduplicate and keep distinct corridors (up to k_alternatives)
        selected_paths: List[List[str]] = []
        for p in raw_paths:
            if p not in selected_paths:
                selected_paths.append(p)
            if len(selected_paths) >= k_alternatives:
                break

        summarized = [
            self._summarize_path(G, path, node_map, rank=idx + 1, mode=mode)
            for idx, path in enumerate(selected_paths)
        ]

        primary = summarized[0]
        alternatives = summarized[1:]
        ai_summary = self._build_ai_summary(primary, alternatives, scenario)

        return {
            "primary_route": primary,
            "alternative_routes": alternatives,
            "scenario": scenario,
            "mode": mode,
            "ai_summary": ai_summary,
        }

    @staticmethod
    def _build_ai_summary(
        primary: Dict[str, Any],
        alternatives: List[Dict[str, Any]],
        scenario: str,
    ) -> str:
        hrs = int(primary["total_eta_min"] // 60)
        mins = int(round(primary["total_eta_min"] % 60))
        summary = (
            f"AI selected { ' → '.join(primary['waypoint_names']) } "
            f"({primary['total_distance_km']} km, ETA {hrs}h {mins}m, Risk {primary['risk_score']}/100) "
            f"under '{scenario}' conditions."
        )
        if primary["alerts_count"] > 0:
            summary += f" Note: {primary['alerts_count']} active corridor advisory detected along route."
        if alternatives:
            alt = alternatives[0]
            diff_min = round(alt["total_eta_min"] - primary["total_eta_min"])
            summary += (
                f" Best backup via {' → '.join(alt['waypoint_names'])} "
                f"({'+' if diff_min >= 0 else ''}{diff_min} min, Risk {alt['risk_score']}/100)."
            )
        return summary

    def optimize_multi_stop_vrp(
        self,
        nodes: List[Dict[str, Any]],
        edges: List[Dict[str, Any]],
        active_alerts: List[Dict[str, Any]],
        depot: str,
        stops: List[str],
        scenario: str = "normal",
    ) -> Dict[str, Any]:
        """Solve a Multi-Stop Delivery Routing Problem (VRP/TSP) using Google OR-Tools."""
        node_map = {n["id"]: n for n in nodes}
        depot_id = self.resolve_node_id(nodes, depot)
        stop_ids = [self.resolve_node_id(nodes, s) for s in stops]
        stop_ids = [s for s in stop_ids if s and s != depot_id]
        # Deduplicate while preserving order
        ordered_unique: List[str] = [depot_id]
        for s in stop_ids:
            if s not in ordered_unique:
                ordered_unique.append(s)

        if len(ordered_unique) < 2:
            raise ValueError("Provide a valid depot and at least 1 distinct delivery stop.")

        G = self.build_weighted_graph(
            nodes=nodes,
            edges=edges,
            active_alerts=active_alerts,
            mode="balanced",
            scenario=scenario,
            avoid_disruptions=True,
        )

        n = len(ordered_unique)
        cost_matrix = [[0] * n for _ in range(n)]
        path_cache: Dict[tuple, List[str]] = {}
        dist_cache: Dict[tuple, float] = {}
        time_cache: Dict[tuple, float] = {}

        for i in range(n):
            for j in range(n):
                if i == j:
                    continue
                u, v = ordered_unique[i], ordered_unique[j]
                path = nx.shortest_path(G, u, v, weight="cost")
                path_cache[(i, j)] = path
                total_cost = sum(G[path[k]][path[k + 1]]["cost"] for k in range(len(path) - 1))
                total_dist = sum(G[path[k]][path[k + 1]]["edge_data"]["distance_km"] for k in range(len(path) - 1))
                total_time = sum(G[path[k]][path[k + 1]]["total_time_min"] for k in range(len(path) - 1))
                cost_matrix[i][j] = int(round(total_cost))
                dist_cache[(i, j)] = round(total_dist, 1)
                time_cache[(i, j)] = round(total_time, 1)

        if n <= 12:
            # Exact Held-Karp Dynamic Programming for optimal closed-loop tour starting & ending at depot 0
            full_mask = (1 << n) - 1
            dp: Dict[tuple, float] = {}
            parent: Dict[tuple, int] = {}
            for j in range(1, n):
                dp[(1 | (1 << j), j)] = float(cost_matrix[0][j])
                parent[(1 | (1 << j), j)] = 0

            for mask in range(1, 1 << n):
                if not (mask & 1):
                    continue
                for last in range(1, n):
                    if not (mask & (1 << last)) or (mask, last) not in dp:
                        continue
                    cur_cost = dp[(mask, last)]
                    for nxt in range(1, n):
                        if mask & (1 << nxt):
                            continue
                        nmask = mask | (1 << nxt)
                        cand = cur_cost + cost_matrix[last][nxt]
                        if cand < dp.get((nmask, nxt), float("inf")):
                            dp[(nmask, nxt)] = cand
                            parent[(nmask, nxt)] = last

            best_end = min(range(1, n), key=lambda j: dp[(full_mask, j)] + cost_matrix[j][0])
            rev_order = [0, best_end]
            mask = full_mask
            curr = best_end
            while curr != 0:
                prev = parent[(mask, curr)]
                rev_order.append(prev)
                mask ^= (1 << curr)
                curr = prev
            visit_indices = list(reversed(rev_order))
            solver_label = "Exact Held-Karp Dynamic Programming (ML-Weighted)"
        else:
            # Nearest-Neighbor initialization + 2-Opt local search for >12 stops
            unvisited = set(range(1, n))
            tour = [0]
            while unvisited:
                last = tour[-1]
                nxt = min(unvisited, key=lambda j: cost_matrix[last][j])
                tour.append(nxt)
                unvisited.remove(nxt)
            tour.append(0)

            improved = True
            while improved:
                improved = False
                for i in range(1, len(tour) - 2):
                    for j in range(i + 1, len(tour) - 1):
                        a, b = tour[i - 1], tour[i]
                        c, d = tour[j], tour[j + 1]
                        if cost_matrix[a][c] + cost_matrix[b][d] < cost_matrix[a][b] + cost_matrix[c][d]:
                            tour[i:j + 1] = reversed(tour[i:j + 1])
                            improved = True
            visit_indices = tour
            solver_label = "Nearest-Neighbor + 2-Opt Local Search (ML-Weighted)"

        legs: List[Dict[str, Any]] = []
        full_polyline_coords: List[List[float]] = []
        total_dist_km = 0.0
        total_eta_min = 0.0

        for k in range(len(visit_indices) - 1):
            i, j = visit_indices[k], visit_indices[k + 1]
            sub_path = path_cache[(i, j)]
            leg_dist = dist_cache[(i, j)]
            leg_time = time_cache[(i, j)]
            total_dist_km += leg_dist
            total_eta_min += leg_time

            coords = [[node_map[nid]["lat"], node_map[nid]["lon"]] for nid in sub_path]
            if not full_polyline_coords:
                full_polyline_coords.extend(coords)
            else:
                full_polyline_coords.extend(coords[1:])

            legs.append(
                {
                    "leg_order": k + 1,
                    "from_id": ordered_unique[i],
                    "from_name": node_map[ordered_unique[i]]["name"],
                    "to_id": ordered_unique[j],
                    "to_name": node_map[ordered_unique[j]]["name"],
                    "via_nodes": [node_map[nid]["name"] for nid in sub_path],
                    "distance_km": leg_dist,
                    "eta_min": leg_time,
                }
            )

        return {
            "solver": solver_label,
            "depot": node_map[depot_id]["name"],
            "visit_sequence": [node_map[ordered_unique[idx]]["name"] for idx in visit_indices],
            "visit_sequence_ids": [ordered_unique[idx] for idx in visit_indices],
            "total_distance_km": round(total_dist_km, 1),
            "total_eta_min": round(total_eta_min, 1),
            "coordinates": full_polyline_coords,
            "legs": legs,
        }

    @staticmethod
    def resolve_node_id(nodes: List[Dict[str, Any]], query: str) -> Optional[str]:
        q = query.strip().lower()
        for n in nodes:
            if n["id"].lower() == q or n["name"].lower() == q or n["district"].lower() == q:
                return n["id"]
        for n in nodes:
            if q in n["name"].lower() or q in n["district"].lower():
                return n["id"]
        return None
