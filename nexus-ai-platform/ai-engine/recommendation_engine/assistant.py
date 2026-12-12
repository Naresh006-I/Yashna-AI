"""
AI Decision Support Assistant for NER Smart Logistics.

Combines TF-IDF + Cosine Similarity intent routing with NER entity extraction
and real-time execution against the XGBoost/LightGBM/NetworkX intelligence engines.
"""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from accessibility_analysis.analyzer import AccessibilityAnalyzer
from risk_prediction.predictor import RiskDelayPredictor
from route_optimization.optimizer import RouteOptimizerEngine

INTENT_EXEMPLARS: Dict[str, List[str]] = {
    "route_query": [
        "what is the safest route from guwahati to tawang",
        "find best route between silchar and aizawl",
        "fastest way to reach imphal from dimapur",
        "how to transport goods from guwahati to gangtok",
        "route optimization from tezpur to itanagar",
        "safest corridor to remote border hub",
    ],
    "alternative_detour": [
        "suggest an alternative route due to heavy rainfall",
        "detour around landslide or flooded road",
        "backup route if nh 27 or nh 6 is blocked",
        "monsoon diversion route recommendation",
        "reroute around active disruption",
    ],
    "low_accessibility": [
        "which districts currently have low accessibility",
        "most isolated areas in north east india",
        "regions needing road infrastructure upgrades",
        "lowest accessibility score districts in arunachal or mizoram",
        "poor connectivity remote locations",
    ],
    "high_risk": [
        "which logistics routes have the highest disruption risk",
        "most dangerous highways during monsoon",
        "landslide prone corridors and flood risk routes",
        "top high risk edges in ner network",
        "predict delivery delays on risky routes",
    ],
    "active_alerts": [
        "what disruptions are active right now",
        "show current alerts landslides floods road blocks",
        "any critical warnings in assam or meghalaya",
        "live weather or traffic alerts",
    ],
    "state_overview": [
        "give me logistics summary for arunachal pradesh",
        "how is connectivity in manipur mizoram nagaland tripura sikkim",
        "state wise accessibility and route status",
    ],
    "model_info": [
        "what ai ml models power nexus ai",
        "explain accuracy roc auc shap features",
        "how does risk prediction and route optimization work",
    ],
}


class LogisticsAIAssistant:
    """Live ML-grounded decision support engine."""

    def __init__(
        self,
        risk_predictor: RiskDelayPredictor,
        accessibility_analyzer: AccessibilityAnalyzer,
        route_optimizer: RouteOptimizerEngine,
    ) -> None:
        self.risk_predictor = risk_predictor
        self.accessibility_analyzer = accessibility_analyzer
        self.route_optimizer = route_optimizer

        # Fit TF-IDF intent classifier over domain exemplars
        self._intent_labels: List[str] = []
        corpus: List[str] = []
        for intent, phrases in INTENT_EXEMPLARS.items():
            for p in phrases:
                self._intent_labels.append(intent)
                corpus.append(p)
        self._vectorizer = TfidfVectorizer(ngram_range=(1, 2), stop_words="english")
        self._corpus_matrix = self._vectorizer.fit_transform(corpus)

    def _classify_intent(self, query: str) -> Tuple[str, float]:
        q_lower = query.lower()
        # Explicit rule boosts for strong domain signals
        if re.search(r"\b(from|between)\b.+\b(to|and)\b", q_lower):
            if any(w in q_lower for w in ("alternative", "detour", "rain", "monsoon", "flood", "landslide", "block")):
                return "alternative_detour", 0.92
            return "route_query", 0.94

        q_vec = self._vectorizer.transform([q_lower])
        sims = cosine_similarity(q_vec, self._corpus_matrix)[0]
        best_idx = int(np.argmax(sims))
        best_score = float(sims[best_idx])
        best_intent = self._intent_labels[best_idx]

        if best_score < 0.14:
            if any(w in q_lower for w in ("alert", "flood", "landslide", "block")):
                return "active_alerts", 0.72
            if any(w in q_lower for w in ("access", "remote", "district", "isolated")):
                return "low_accessibility", 0.72
            if any(w in q_lower for w in ("risk", "delay", "danger")):
                return "high_risk", 0.72
        return best_intent, round(max(best_score, 0.55), 2)

    @staticmethod
    def _extract_entities(
        query: str,
        nodes: List[Dict[str, Any]],
        districts: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        q_lower = query.lower()
        found_nodes: List[Tuple[int, Dict[str, Any]]] = []
        for n in nodes:
            pos = q_lower.find(n["name"].lower())
            if pos != -1:
                found_nodes.append((pos, n))
        found_nodes.sort(key=lambda item: item[0])

        states = sorted({d["state"] for d in districts})
        found_state = next((s for s in states if s.lower() in q_lower), None)

        scenario = "normal"
        if any(w in q_lower for w in ("heavy rain", "rainfall", "monsoon", "flood")):
            scenario = "monsoon"
        if any(w in q_lower for w in ("severe", "storm", "cyclone", "extreme")):
            scenario = "severe_storm"

        mode = "balanced"
        if any(w in q_lower for w in ("safe", "safest", "secure", "avoid")):
            mode = "safest"
        elif any(w in q_lower for w in ("fast", "fastest", "quick", "urgent")):
            mode = "fastest"
        elif any(w in q_lower for w in ("eco", "fuel", "green")):
            mode = "eco"

        return {
            "nodes": [n for _, n in found_nodes],
            "state": found_state,
            "scenario": scenario,
            "mode": mode,
        }

    def answer(
        self,
        message: str,
        nodes: List[Dict[str, Any]],
        edges: List[Dict[str, Any]],
        districts: List[Dict[str, Any]],
        active_alerts: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        intent, confidence = self._classify_intent(message)
        entities = self._extract_entities(message, nodes, districts)
        mentioned_nodes = entities["nodes"]

        # Route / Detour resolution when 2 nodes or 1 destination node is detected
        if intent in ("route_query", "alternative_detour") or len(mentioned_nodes) >= 2:
            origin_id = mentioned_nodes[0]["id"] if len(mentioned_nodes) >= 2 else "GUW"
            dest_id = (
                mentioned_nodes[1]["id"]
                if len(mentioned_nodes) >= 2
                else (mentioned_nodes[0]["id"] if len(mentioned_nodes) == 1 else None)
            )
            if dest_id and origin_id != dest_id:
                mode = "safest" if intent == "alternative_detour" else entities["mode"]
                result = self.route_optimizer.optimize_route(
                    nodes=nodes,
                    edges=edges,
                    active_alerts=active_alerts,
                    origin=origin_id,
                    destination=dest_id,
                    mode=mode,
                    scenario=entities["scenario"],
                    avoid_disruptions=True,
                )
                p = result["primary_route"]
                alts = result["alternative_routes"]
                hrs, mins = int(p["total_eta_min"] // 60), int(round(p["total_eta_min"] % 60))

                lines = [
                    f"### Recommended {mode.title()} Corridor: **{p['origin']} → {p['destination']}**",
                    f"Under **{entities['scenario'].replace('_', ' ')}** telemetry, the AI engine selected:",
                    f"- **Path:** {' → '.join(p['waypoint_names'])}",
                    f"- **Distance & ETA:** `{p['total_distance_km']} km` · `{hrs}h {mins}m` (includes `+{p['predicted_delay_min']} min` ML weather/disruption buffer)",
                    f"- **Corridor Risk Score:** `{p['risk_score']}/100` · Efficiency: `{p['efficiency_score']}/100`",
                ]
                if p["shap_drivers"]:
                    top_driver = p["shap_drivers"][0]
                    lines.append(f"- **Primary Risk Factor:** {top_driver['label']} on `{p['riskiest_segment']}`")
                if alts:
                    a = alts[0]
                    ah, am = int(a["total_eta_min"] // 60), int(round(a["total_eta_min"] % 60))
                    lines.append(
                        f"\n**Alternative Detour:** {' → '.join(a['waypoint_names'])} "
                        f"(`{a['total_distance_km']} km`, `{ah}h {am}m`, Risk `{a['risk_score']}/100`)."
                    )

                return {
                    "reply": "\n".join(lines),
                    "intent": intent,
                    "confidence": confidence,
                    "cards": [
                        {
                            "type": "route",
                            "origin_id": p["origin_id"],
                            "destination_id": p["destination_id"],
                            "mode": mode,
                            "scenario": entities["scenario"],
                            "primary": {
                                "waypoints": p["waypoint_names"],
                                "distance_km": p["total_distance_km"],
                                "eta_min": p["total_eta_min"],
                                "risk_score": p["risk_score"],
                            },
                            "alternatives_count": len(alts),
                        }
                    ],
                    "sources": ["Risk Prediction Engine", "Delay Forecasting", "Corridor Router"],
                }

        if intent == "alternative_detour":
            # General detour advice for currently impacted alerts
            impacted = active_alerts[:3]
            lines = ["### Active Disruption Detour Recommendations"]
            if not impacted:
                lines.append("No active corridor blockages require emergency detours right now. All primary NH corridors are operating normally.")
            else:
                for a in impacted:
                    lines.append(f"- **{a['title']}** ({a['location']}): {a['recommendation']}")
            return {
                "reply": "\n".join(lines),
                "intent": intent,
                "confidence": confidence,
                "cards": [{"type": "alerts", "count": len(impacted)}],
                "sources": ["Live Disruption Monitor", "NER Corridor Graph"],
            }

        if intent == "low_accessibility":
            scores = self.accessibility_analyzer.score_all_districts(nodes, edges, districts, active_alerts)
            if entities["state"]:
                filtered = [s for s in scores if s["state"].lower() == entities["state"].lower()]
            else:
                filtered = scores
            lowest = filtered[:5]
            lines = [
                f"### Lowest Accessibility Districts{' in ' + entities['state'] if entities['state'] else ' Across NER'}",
                "Evaluated across road connectivity, hub travel time, terrain difficulty, weather impact, and route redundancy:",
            ]
            for d in lowest:
                lines.append(
                    f"- **{d['district']}** ({d['state']}) — Score: **{d['accessibility_score']}/100** "
                    f"(`{d['ml_cluster']}`) · Nearest Tier-1 Hub: `{round(d['nearest_hub_time_min']/60, 1)}h` · "
                    f"Priority: *{d['priority_intervention']}*"
                )
            return {
                "reply": "\n".join(lines),
                "intent": intent,
                "confidence": confidence,
                "cards": [
                    {
                        "type": "accessibility",
                        "districts": [
                            {
                                "district": d["district"],
                                "state": d["state"],
                                "score": d["accessibility_score"],
                                "tier": d["tier"],
                            }
                            for d in lowest
                        ],
                    }
                ],
                "sources": ["Accessibility Intelligence", "Regional Corridor Network"],
            }

        if intent == "high_risk":
            node_map = {n["id"]: n for n in nodes}
            alert_by_edge = {a["edge_id"]: a for a in active_alerts if a.get("edge_id")}
            scored_edges = []
            for e in edges:
                pred = self.risk_predictor.predict_edge(
                    edge=e,
                    node_map=node_map,
                    scenario=entities["scenario"],
                    active_alert=alert_by_edge.get(e["id"]),
                    explain=True,
                )
                scored_edges.append(
                    {
                        "corridor": f"{node_map[e['source']]['name']} → {node_map[e['target']]['name']}",
                        "highway": e["highway"],
                        "distance_km": e["distance_km"],
                        "risk_score": pred["risk_score"],
                        "delay_min": pred["total_delay_minutes"],
                        "driver": pred["shap_drivers"][0]["label"] if pred["shap_drivers"] else "Terrain & Weather",
                    }
                )
            scored_edges.sort(key=lambda x: x["risk_score"], reverse=True)
            top5 = scored_edges[:5]
            lines = [
                f"### Top High-Risk Logistics Corridors ({entities['scenario'].replace('_', ' ').title()} Telemetry)",
            ]
            for r in top5:
                lines.append(
                    f"- **{r['corridor']}** ({r['highway']}, {r['distance_km']} km) — "
                    f"Risk: **{r['risk_score']}/100**, Expected Delay: `+{r['delay_min']} min` · Key Factor: *{r['driver']}*"
                )
            return {
                "reply": "\n".join(lines),
                "intent": intent,
                "confidence": confidence,
                "cards": [{"type": "risk_corridors", "corridors": top5}],
                "sources": ["Risk Prediction Engine", "Delay Forecasting"],
            }

        if intent == "active_alerts":
            crit = [a for a in active_alerts if a["severity"] == "critical"]
            warn = [a for a in active_alerts if a["severity"] == "warning"]
            lines = [
                f"### Live Disruption Intelligence ({len(active_alerts)} Active Advisories)",
                f"- **Critical:** {len(crit)} · **Warning:** {len(warn)} · **Info:** {len(active_alerts) - len(crit) - len(warn)}",
            ]
            for a in active_alerts[:4]:
                lines.append(f"- **[{a['severity'].upper()}] {a['title']}** ({a['location']}) — Delay `+{a.get('delay_minutes', 0)} min`. *Action:* {a['recommendation']}")
            return {
                "reply": "\n".join(lines),
                "intent": intent,
                "confidence": confidence,
                "cards": [{"type": "alerts", "count": len(active_alerts)}],
                "sources": ["Live Disruption Monitor"],
            }

        if intent == "state_overview":
            scores = self.accessibility_analyzer.score_all_districts(nodes, edges, districts, active_alerts)
            target_state = entities["state"]
            if target_state:
                st_scores = [s for s in scores if s["state"].lower() == target_state.lower()]
                avg_sc = round(float(np.mean([s["accessibility_score"] for s in st_scores])), 1) if st_scores else 0
                lines = [
                    f"### {target_state} Logistics & Accessibility Snapshot",
                    f"- **Hubs Monitored:** {len(st_scores)} · **Mean Accessibility Score:** `{avg_sc}/100`",
                ]
                for s in st_scores:
                    lines.append(f"- **{s['district']} ({s['hub_name']})**: Score `{s['accessibility_score']}/100` ({s['ml_cluster']}) · Alt Routes: `{s['alt_route_redundancy']}`")
            else:
                by_state: Dict[str, List[int]] = {}
                for s in scores:
                    by_state.setdefault(s["state"], []).append(s["accessibility_score"])
                lines = ["### State-Wise NER Accessibility Overview"]
                for st, vals in sorted(by_state.items(), key=lambda x: np.mean(x[1])):
                    lines.append(f"- **{st}**: Avg Score `{round(float(np.mean(vals)), 1)}/100` across {len(vals)} monitored hubs")
            return {
                "reply": "\n".join(lines),
                "intent": intent,
                "confidence": confidence,
                "cards": [],
                "sources": ["Accessibility Intelligence", "NER District Telemetry"],
            }

        lines = [
            "### Yashna Ai Logistics Intelligence Capabilities",
            "- **Route Optimization:** Multi-objective highway routing across 32 NER hubs with disaster avoidance and alternative detours.",
            "- **Disruption & Delay Forecasting:** Live corridor risk scoring incorporating rainfall, terrain slope, and active incidents.",
            "- **Accessibility Intelligence:** District-level connectivity scoring and infrastructure upgrade simulation.",
            "\nTry asking: *\"What is the safest route from Guwahati to Tawang?\"* or *\"Which districts currently have low accessibility?\"*",
        ]
        return {
            "reply": "\n".join(lines),
            "intent": "model_info",
            "confidence": confidence,
            "cards": [],
            "sources": ["Logistics Decision Engine"],
        }
