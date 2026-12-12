# Nexus AI — System Architecture & ML Pipeline

## Overview

Nexus AI combines geospatial graph modeling across 32 North Eastern Region (NER) hubs and 48 highway corridors with trained gradient-boosted ML models and exact combinatorial routing.

## AI / ML Engine (`ai-engine/`)

1. **Disruption Risk & Delay Prediction (`risk_prediction/predictor.py`)**
   - **XGBoost Classifier (`n_estimators=220`, `max_depth=5`)**: Predicts corridor disruption probability across terrain slope, landslide susceptibility, flood-plain exposure, 24h rainfall intensity, soil saturation, bridge density, lane width, and seasonal monsoon index.
   - **LightGBM Regressor (`n_estimators=240`, `num_leaves=31`)**: Predicts expected transit delay in minutes.
   - **Explainability**: Exact TreeSHAP feature attributions computed natively via XGBoost `pred_contribs=True`.

2. **Accessibility Intelligence (`accessibility_analysis/analyzer.py`)**
   - **NetworkX Graph Topology**: Computes shortest travel time to Tier-1 multimodal hubs, edge-disjoint alternative corridor redundancy, and betweenness centrality.
   - **LightGBM Regressor + Gaussian Mixture Clustering (`k=4`)**: Scores all 32 NER districts across 6 accessibility pillars and supports live infrastructure intervention simulation.

3. **Route & Fleet Optimization (`route_optimization/optimizer.py`)**
   - **Point-to-Point**: NetworkX Yen's K-Shortest Simple Paths (`shortest_simple_paths`) weighted dynamically by ML risk, delay, distance, and terrain gradient (`balanced`, `safest`, `fastest`, `eco`).
   - **Multi-Stop Fleet VRP**: Exact Held-Karp Dynamic Programming (`n <= 12` stops) and Nearest-Neighbor + 2-Opt Local Search (`n > 12`).

4. **AI Decision Support Assistant (`recommendation_engine/assistant.py`)**
   - TF-IDF + Cosine Similarity intent router paired with NER hub/state entity extraction and live execution against the ML engines.
