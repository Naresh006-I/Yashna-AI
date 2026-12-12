"""Collect real data for Nexus (North East India).

  pip install requests pandas
  python fetch_ner_data.py static   # roads, landslides, earthquakes (run once)
  python fetch_ner_data.py train    # real landslide labels + past rainfall (run once)
  python fetch_ner_data.py live     # weather, river flow, alerts (run repeatedly)

Output goes to ./real_data/. Run from the project root so the hubs file is found.
"""
import json
import sys
import time
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pandas as pd
import requests

OUT = Path("real_data")
HEADERS = {"User-Agent": "nexus-ner-student-project/1.0"}
LAT, LON = (21.9, 29.5), (87.9, 97.5)  # box around the 8 states (also clips neighbours)
STATES = ["AS", "AR", "ML", "MN", "MZ", "NL", "TR", "SK"]

GSI_URL = "https://data.bharatlas.com/environment/gsi-landslide-inventory/GSI_Landslide_Inventory.geojson"
GLC_URL = "https://data.nasa.gov/docs/legacy/Global_Landslide_Catalog_Export/Global_Landslide_Catalog_Export_rows.csv"
SACHET_URL = "https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml"


def get(url, **kw):
    r = requests.get(url, headers=HEADERS, timeout=180, **kw)
    r.raise_for_status()
    return r


def hubs():
    """Use the project's own hubs if present, else the 8 state capitals."""
    f = Path("data/road_data/ner_nodes.json")
    if f.exists():
        data = json.loads(f.read_text(encoding="utf-8"))
        rows = data if isinstance(data, list) else data.get("nodes", [])
        out = []
        for n in rows:
            lat = n.get("lat", n.get("latitude"))
            lon = n.get("lon", n.get("lng", n.get("longitude")))
            if lat is not None and lon is not None:
                out.append((str(n.get("name", n.get("id"))), float(lat), float(lon)))
        if out:
            return out
        print("Could not read coordinates from ner_nodes.json, using state capitals")
    return [("Guwahati", 26.14, 91.74), ("Itanagar", 27.08, 93.61),
            ("Shillong", 25.58, 91.89), ("Imphal", 24.82, 93.94),
            ("Aizawl", 23.73, 92.72), ("Kohima", 25.67, 94.11),
            ("Agartala", 23.83, 91.29), ("Gangtok", 27.33, 88.61)]


def in_ner(lat, lon):
    return LAT[0] <= lat <= LAT[1] and LON[0] <= lon <= LON[1]


def roads():
    for s in STATES:
        q = f"""[out:json][timeout:170];
        area["ISO3166-2"="IN-{s}"]->.a;
        way["highway"~"^(trunk|primary|secondary)$"](area.a);
        out tags geom;"""
        r = requests.post("https://overpass-api.de/api/interpreter",
                          data={"data": q}, headers=HEADERS, timeout=200)
        r.raise_for_status()
        (OUT / f"roads_{s}.json").write_text(r.text, encoding="utf-8")
        print(s, len(r.json()["elements"]), "road segments")
        time.sleep(15)  # be polite to the free server


def landslides_gsi():
    features = get(GSI_URL).json()["features"]
    keep = []
    for f in features:
        g = f.get("geometry") or {}
        if g.get("type") == "Point":
            lon, lat = g["coordinates"][:2]
            if in_ner(lat, lon):
                keep.append(f)
    (OUT / "landslides_gsi_ner.geojson").write_text(
        json.dumps({"type": "FeatureCollection", "features": keep}), encoding="utf-8")
    print(len(keep), "GSI landslide points in the NER box")


def earthquakes():
    r = get("https://earthquake.usgs.gov/fdsnws/event/1/query", params={
        "format": "csv", "starttime": "2000-01-01", "minmagnitude": 4,
        "minlatitude": LAT[0], "maxlatitude": LAT[1],
        "minlongitude": LON[0], "maxlongitude": LON[1]})
    (OUT / "earthquakes.csv").write_text(r.text, encoding="utf-8")


def elevations():
    h = hubs()
    e = get("https://api.open-meteo.com/v1/elevation", params={
        "latitude": ",".join(str(x[1]) for x in h[:100]),
        "longitude": ",".join(str(x[2]) for x in h[:100])}).json()["elevation"]
    pd.DataFrame([(*x, z) for x, z in zip(h, e)],
                 columns=["hub", "lat", "lon", "elevation_m"]).to_csv(
        OUT / "hub_elevation.csv", index=False)


def rain_before(lat, lon, day):
    """Real rainfall in the 1, 3 and 7 days ending on `day`."""
    j = get("https://archive-api.open-meteo.com/v1/archive", params={
        "latitude": lat, "longitude": lon,
        "start_date": (day - timedelta(days=6)).strftime("%Y-%m-%d"),
        "end_date": day.strftime("%Y-%m-%d"),
        "daily": "precipitation_sum", "timezone": "Asia/Kolkata"}).json()
    p = [v or 0 for v in j["daily"]["precipitation_sum"]]
    return p[-1], sum(p[-3:]), sum(p)


def training_table():
    df = pd.read_csv(GLC_URL)
    df = df[(df.country_name == "India")
            & df.latitude.between(*LAT) & df.longitude.between(*LON)].copy()
    df["date"] = pd.to_datetime(df.event_date, errors="coerce")
    df = df.dropna(subset=["date"])
    rows = []
    for e in df.itertuples():
        # label 1 = recorded landslide day, label 0 = same place, same season, a year earlier
        for day, label in [(e.date, 1), (e.date - timedelta(days=365), 0)]:
            r1, r3, r7 = rain_before(e.latitude, e.longitude, day)
            rows.append((e.latitude, e.longitude, day.date(), r1, r3, r7, label))
            time.sleep(0.5)
    pd.DataFrame(rows, columns=["lat", "lon", "date", "rain_1d", "rain_3d",
                                "rain_7d", "landslide"]).to_csv(
        OUT / "training_landslide_rain.csv", index=False)
    print(len(rows), "training rows")


def append(path, rows):
    if rows:
        pd.DataFrame(rows).to_csv(path, mode="a", index=False, header=not path.exists())


def live():
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    weather, river = [], []
    for name, lat, lon in hubs():
        w = get("https://api.open-meteo.com/v1/forecast", params={
            "latitude": lat, "longitude": lon,
            "current": "temperature_2m,precipitation,wind_speed_10m"}).json()["current"]
        weather.append({"fetched": now, "hub": name, **w})
        f = get("https://flood-api.open-meteo.com/v1/flood", params={
            "latitude": lat, "longitude": lon,
            "daily": "river_discharge", "forecast_days": 7}).json()["daily"]
        river += [{"fetched": now, "hub": name, "date": d, "discharge_m3s": q}
                  for d, q in zip(f["time"], f["river_discharge"])]
        time.sleep(0.3)
    append(OUT / "weather_log.csv", weather)
    append(OUT / "river_log.csv", river)
    items = ET.fromstring(get(SACHET_URL).content).findall(".//item")
    append(OUT / "alerts_log.csv", [
        {"fetched": now, "title": i.findtext("title"), "link": i.findtext("link"),
         "published": i.findtext("pubDate")} for i in items])
    print(len(weather), "weather rows,", len(items), "national alerts (filter by NE district)")


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    mode = sys.argv[1] if len(sys.argv) > 1 else "live"
    jobs = {"static": [roads, landslides_gsi, earthquakes, elevations],
            "train": [training_table], "live": [live]}
    if mode not in jobs:
        sys.exit("Use: static, train or live")
    for job in jobs[mode]:
        try:
            job()
        except Exception as ex:  # one failed source should not stop the others
            print(f"{job.__name__} failed: {ex}")
