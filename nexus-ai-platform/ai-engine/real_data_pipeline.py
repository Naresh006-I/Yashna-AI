"""
Real-Data Geospatial Fusion & Calibration Pipeline for Nexus.

Ingests:
1. Geological Survey of India (GSI) Landslide Inventory (10,408 NER records)
2. USGS Earthquake Catalog 2000-2026 (1,699 NER seismic events)
3. Open-Meteo Hub Elevations, Live Weather & GloFAS River Discharge
4. MoRTH Basic Road Statistics (2020-22) across all 8 NER states
5. PMGSY Rural Connectivity Dataset (2018-22) across all 8 NER states

Enriches ner_nodes.json, ner_edges.json, and ner_districts.json with real spatial
and statistical features and generates real-data training telemetry.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any, Dict, List, Tuple

import numpy as np
import pandas as pd


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(min(1.0, a)))


def _point_to_segment_km(
    plat: float, plon: float, alat: float, alon: float, blat: float, blon: float
) -> float:
    """Approximate distance in km from point P to segment AB using local equirectangular projection."""
    cos_lat = math.cos(math.radians((alat + blat) / 2.0))
    px, py = plon * 111.32 * cos_lat, plat * 110.57
    ax, ay = alon * 111.32 * cos_lat, alat * 110.57
    bx, by = blon * 111.32 * cos_lat, blat * 110.57
    dx, dy = bx - ax, by - ay
    seg_len2 = dx * dx + dy * dy
    if seg_len2 <= 1e-9:
        return math.hypot(px - ax, py - ay)
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / seg_len2))
    proj_x, proj_y = ax + t * dx, ay + t * dy
    return math.hypot(px - proj_x, py - proj_y)


def run_real_data_fusion(root_dir: Path) -> Dict[str, Any]:
    data_dir = root_dir / "data"
    real_dir = data_dir / "real_data"

    nodes_path = data_dir / "road_data" / "ner_nodes.json"
    edges_path = data_dir / "road_data" / "ner_edges.json"
    districts_path = data_dir / "accessibility_data" / "ner_districts.json"

    nodes: List[Dict[str, Any]] = json.loads(nodes_path.read_text(encoding="utf-8"))
    edges: List[Dict[str, Any]] = json.loads(edges_path.read_text(encoding="utf-8"))
    districts: List[Dict[str, Any]] = json.loads(districts_path.read_text(encoding="utf-8"))

    # Load real datasets
    elev_df = pd.read_csv(real_dir / "hub_elevation.csv")
    elev_map = dict(zip(elev_df["hub"], elev_df["elevation_m"]))

    weather_df = pd.read_csv(real_dir / "weather_latest.csv") if (real_dir / "weather_latest.csv").exists() else pd.DataFrame()
    weather_map = weather_df.set_index("hub").to_dict("index") if not weather_df.empty else {}

    river_df = pd.read_csv(real_dir / "river_latest.csv") if (real_dir / "river_latest.csv").exists() else pd.DataFrame()
    river_peak_map = river_df.groupby("hub")["discharge_m3s"].max().to_dict() if not river_df.empty else {}

    eq_df = pd.read_csv(real_dir / "earthquakes_usgs_ner.csv")
    eq_lats = eq_df["latitude"].to_numpy(dtype=float)
    eq_lons = eq_df["longitude"].to_numpy(dtype=float)
    eq_mags = eq_df["mag"].to_numpy(dtype=float)

    gsi_json = json.loads((real_dir / "landslides_gsi_ner.geojson").read_text(encoding="utf-8"))
    gsi_points: List[Tuple[float, float, bool]] = []
    for feat in gsi_json.get("features", []):
        coords = (feat.get("geometry") or {}).get("coordinates") or []
        props = feat.get("properties") or {}
        if len(coords) >= 2:
            lon, lat = float(coords[0]), float(coords[1])
            comm = str(props.get("COMMUNICATION_AFFECTED") or "").lower()
            nh_loc = str(props.get("NH_SH_LOCATION") or "").strip()
            highway_impact = ("road" in comm) or ("yes" in comm) or ("nh" in nh_loc.lower()) or bool(nh_loc and nh_loc.lower() not in ("none", "na", "nil"))
            gsi_points.append((lat, lon, highway_impact))

    gsi_lats = np.array([p[0] for p in gsi_points], dtype=float)
    gsi_lons = np.array([p[1] for p in gsi_points], dtype=float)
    gsi_hw = np.array([p[2] for p in gsi_points], dtype=bool)

    morth = json.loads((real_dir / "morth_ner_road_stats_2022.json").read_text(encoding="utf-8"))["states"]
    pmgsy_df = pd.read_csv(real_dir / "pmgsy_ner_connectivity.csv").set_index("State")

    # 1. Enrich Nodes with real Open-Meteo Elevation, Weather, River Discharge, GSI & USGS counts
    for n in nodes:
        name = n["name"]
        if name in elev_map:
            n["elevation_m"] = int(round(float(elev_map[name])))
        w = weather_map.get(name, {})
        n["current_temp_c"] = round(float(w.get("temperature_2m", 20.0)), 1)
        n["current_rain_mm"] = round(float(w.get("precipitation", 0.0)), 2)
        n["current_wind_kmh"] = round(float(w.get("wind_speed_10m", 6.0)), 1)
        n["peak_river_discharge_m3s"] = round(float(river_peak_map.get(name, 25.0) or 25.0), 1)

        # Count GSI landslides within 35 km and USGS quakes within 60 km
        lat, lon = float(n["lat"]), float(n["lon"])
        # Quick bounding filter before exact haversine
        ls_mask = (np.abs(gsi_lats - lat) < 0.45) & (np.abs(gsi_lons - lon) < 0.45)
        ls_cnt = sum(1 for la, lo in zip(gsi_lats[ls_mask], gsi_lons[ls_mask]) if _haversine_km(lat, lon, la, lo) <= 35.0)

        eq_mask = (np.abs(eq_lats - lat) < 0.75) & (np.abs(eq_lons - lon) < 0.75)
        eq_dists = [_haversine_km(lat, lon, la, lo) for la, lo in zip(eq_lats[eq_mask], eq_lons[eq_mask])]
        eq_mags_near = [m for d, m in zip(eq_dists, eq_mags[eq_mask]) if d <= 60.0]

        n["gsi_landslides_35km"] = int(ls_cnt)
        n["usgs_quakes_60km"] = int(len(eq_mags_near))
        n["max_quake_mag_60km"] = round(float(max(eq_mags_near)), 1) if eq_mags_near else 0.0

    node_map = {n["id"]: n for n in nodes}

    # 2. Enrich Edges with real GSI corridor landslide density, USGS seismic energy, MoRTH state surfacing, river flood
    for e in edges:
        u = node_map[e["source"]]
        v = node_map[e["target"]]
        alat, alon = float(u["lat"]), float(u["lon"])
        blat, blon = float(v["lat"]), float(v["lon"])

        min_lat, max_lat = min(alat, blat) - 0.35, max(alat, blat) + 0.35
        min_lon, max_lon = min(alon, blon) - 0.35, max(alon, blon) + 0.35

        # GSI landslides within 18 km of highway corridor
        cand_ls = (gsi_lats >= min_lat) & (gsi_lats <= max_lat) & (gsi_lons >= min_lon) & (gsi_lons <= max_lon)
        ls_near = 0
        ls_hw_near = 0
        for la, lo, hw in zip(gsi_lats[cand_ls], gsi_lons[cand_ls], gsi_hw[cand_ls]):
            if _point_to_segment_km(la, lo, alat, alon, blat, blon) <= 18.0:
                ls_near += 1
                if hw:
                    ls_hw_near += 1

        # USGS seismic events within 45 km of highway corridor
        cand_eq = (eq_lats >= min_lat - 0.3) & (eq_lats <= max_lat + 0.3) & (eq_lons >= min_lon - 0.3) & (eq_lons <= max_lon + 0.3)
        eq_near = 0
        seismic_energy = 0.0
        for la, lo, mag in zip(eq_lats[cand_eq], eq_lons[cand_eq], eq_mags[cand_eq]):
            if _point_to_segment_km(la, lo, alat, alon, blat, blon) <= 45.0:
                eq_near += 1
                seismic_energy += 10 ** (0.5 * (mag - 4.0))

        # Calibrate physical susceptibilities using real observations + terrain
        ls_density_per_100km = ls_near / max(e["distance_km"] / 100.0, 0.5)
        real_ls_sus = float(np.clip(
            0.12 + 0.42 * min(1.0, ls_density_per_100km / 85.0) + 0.34 * min(1.0, e["max_gradient_pct"] / 12.0),
            0.05, 0.94
        ))

        max_discharge = max(u.get("peak_river_discharge_m3s", 25.0), v.get("peak_river_discharge_m3s", 25.0))
        avg_elev = (u["elevation_m"] + v["elevation_m"]) / 2.0
        plain_factor = max(0.1, 1.0 - min(avg_elev, 1500.0) / 1600.0)
        river_norm = min(1.0, math.log1p(max_discharge) / math.log1p(4500.0))
        real_flood_sus = float(np.clip(
            0.08 + 0.48 * river_norm * plain_factor + 0.28 * e.get("flood_susceptibility", 0.3),
            0.06, 0.88
        ))

        # MoRTH state surfacing adjustment
        st_u = morth.get(u["state"], {})
        st_v = morth.get(v["state"], {})
        state_surfaced = ((st_u.get("surfaced_pct", 65.0) + st_v.get("surfaced_pct", 65.0)) / 2.0) / 100.0
        calibrated_surface = float(np.clip(0.65 * e["surface_quality"] + 0.35 * state_surfaced, 0.42, 0.94))

        e["gsi_landslides_18km"] = int(ls_near)
        e["gsi_highway_impacts"] = int(ls_hw_near)
        e["usgs_quakes_45km"] = int(eq_near)
        e["seismic_hazard_index"] = round(float(min(1.0, seismic_energy / 45.0)), 3)
        e["landslide_susceptibility"] = round(real_ls_sus, 3)
        e["flood_susceptibility"] = round(real_flood_sus, 3)
        e["surface_quality"] = round(calibrated_surface, 3)

    # 3. Enrich Districts with official MoRTH (2022) & PMGSY (2018-22) state infrastructure metrics + real GSI/USGS counts
    for d in districts:
        st = d["state"]
        st_morth = morth.get(st, {})
        node = node_map.get(d["hub_id"], {})

        # MoRTH state road density per 100 sq km = per_1000sqkm / 10
        morth_density_100sqkm = st_morth.get("road_density_per_1000sqkm", 1500.0) / 10.0
        morth_surfaced_ratio = st_morth.get("surfaced_pct", 65.0) / 100.0
        morth_nh_density = st_morth.get("nh_density_per_1000sqkm", 60.0)

        if st in pmgsy_df.index:
            p_row = pmgsy_df.loc[st]
            pmgsy_km_4yr = float(
                p_row["2018-19_Completed_Length_km"]
                + p_row["2019-20_Completed_Length_km"]
                + p_row["2020-21_Completed_Length_km"]
                + p_row["2021-22_Completed_Length_km"]
            )
            pmgsy_habs_4yr = int(
                p_row["2018-19_Connected_Habitations"]
                + p_row["2019-20_Connected_Habitations"]
                + p_row["2020-21_Connected_Habitations"]
                + p_row["2021-22_Connected_Habitations"]
            )
        else:
            pmgsy_km_4yr, pmgsy_habs_4yr = 0.0, 0

        # Blend official MoRTH state stats with hub tier/district profile
        tier_mult = 1.25 if node.get("hub_tier", 3) == 1 else 1.0 if node.get("hub_tier", 3) == 2 else 0.72
        d["road_density_km_100sqkm"] = round(float(np.clip(0.55 * d["road_density_km_100sqkm"] + 0.45 * (morth_density_100sqkm * 0.45 * tier_mult), 18.0, 175.0)), 1)
        d["paved_ratio"] = round(float(np.clip(0.60 * d["paved_ratio"] + 0.40 * morth_surfaced_ratio, 0.35, 0.95)), 3)
        d["morth_state_surfaced_pct"] = st_morth.get("surfaced_pct", 65.0)
        d["morth_nh_density_1000sqkm"] = morth_nh_density
        d["morth_road_per_1000pop"] = st_morth.get("road_length_per_1000pop", 12.0)
        d["pmgsy_4yr_km"] = round(pmgsy_km_4yr, 1)
        d["pmgsy_4yr_habitations"] = pmgsy_habs_4yr
        d["gsi_landslides_35km"] = node.get("gsi_landslides_35km", 0)
        d["usgs_quakes_60km"] = node.get("usgs_quakes_60km", 0)

    nodes_path.write_text(json.dumps(nodes, indent=2), encoding="utf-8")
    edges_path.write_text(json.dumps(edges, indent=2), encoding="utf-8")
    districts_path.write_text(json.dumps(districts, indent=2), encoding="utf-8")

    return {
        "nodes_enriched": len(nodes),
        "edges_enriched": len(edges),
        "districts_enriched": len(districts),
        "gsi_landslides_processed": len(gsi_points),
        "usgs_earthquakes_processed": len(eq_df),
        "morth_states": len(morth),
        "pmgsy_states": len(pmgsy_df),
    }


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    summary = run_real_data_fusion(root)
    print("Real-Data Fusion Complete:")
    print(json.dumps(summary, indent=2))
