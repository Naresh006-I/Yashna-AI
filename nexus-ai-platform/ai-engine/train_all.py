"""Train and verify all Nexus AI ML models using real NER datasets."""

import json
import sys
from pathlib import Path

AI_DIR = Path(__file__).resolve().parent
ROOT_DIR = AI_DIR.parent
DATA_DIR = ROOT_DIR / "data"
ARTIFACTS_DIR = AI_DIR / "artifacts"

if str(AI_DIR) not in sys.path:
    sys.path.insert(0, str(AI_DIR))

from accessibility_analysis.analyzer import AccessibilityAnalyzer
from real_data_pipeline import run_real_data_fusion
from risk_prediction.predictor import RiskDelayPredictor


def main() -> None:
    if (DATA_DIR / "real_data" / "earthquakes_usgs_ner.csv").exists():
        fusion_stats = run_real_data_fusion(ROOT_DIR)
        print("Real-Data Fusion Summary:")
        print(json.dumps(fusion_stats, indent=2))

    nodes = json.loads((DATA_DIR / "road_data" / "ner_nodes.json").read_text(encoding="utf-8"))
    edges = json.loads((DATA_DIR / "road_data" / "ner_edges.json").read_text(encoding="utf-8"))
    districts = json.loads((DATA_DIR / "accessibility_data" / "ner_districts.json").read_text(encoding="utf-8"))

    risk_predictor = RiskDelayPredictor(artifacts_dir=ARTIFACTS_DIR, data_dir=DATA_DIR)
    risk_predictor.ensure_ready(nodes, edges, force_retrain=True)

    acc_analyzer = AccessibilityAnalyzer(artifacts_dir=ARTIFACTS_DIR)
    acc_analyzer.ensure_ready(nodes, edges, districts, force_retrain=True)

    print("\nRisk & Delay Model Metrics:")
    print(json.dumps(risk_predictor.metrics, indent=2))
    print("\nAccessibility Model Metrics:")
    print(json.dumps(acc_analyzer.metrics, indent=2))


if __name__ == "__main__":
    main()
