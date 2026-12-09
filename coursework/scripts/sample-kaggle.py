"""Build the CIP shipment sample from the downloaded Kaggle dataset ZIP."""
import csv
import hashlib
import io
import json
import sys
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[1] / "data/coursework/source"
with zipfile.ZipFile(sys.argv[1]) as archive:
    content = archive.read("trade_customs_dataset.csv")
reader = csv.DictReader(io.StringIO(content.decode("utf-8-sig"), newline=""))
rows = list(reader)
ids = {r["Shipment_ID"] for r in rows}
if "" in ids or len(ids) != len(rows) or len(ids) < 6000:
    raise ValueError("Expected at least 6,000 distinct shipment IDs")
# Both apps rank the same public IDs. Save all 22 fields for inspection
# and a smaller three-field index for the browser to load.
sample = sorted(rows, key=lambda r: hashlib.sha256(("3009:" + r["Shipment_ID"]).encode()).hexdigest())[:6000]
source = {
    "url": "https://www.kaggle.com/datasets/ziya07/cross-border-trade-and-customs-delay-dataset",
    "publisher": "Ziya (ziya07)", "licence": "CC0 1.0", "accessed": "2026-11-24",
    "originalCsvSha256": hashlib.sha256(content).hexdigest(), "originalRows": len(rows),
    "sampling": "First 6,000 unique shipment IDs ranked by SHA-256 of 3009:<Shipment_ID>.",
    "columns": reader.fieldnames, "rows": [list(r.values()) for r in sample]
}
root.mkdir(exist_ok=True, parents=True)
for name, data in [("kaggle-sample.json", source), ("shipment-index.json", [
    [r["Shipment_ID"], r["Commodity_Type"], r["Declared_Value_USD"]] for r in sample
])]:
    (root / name).write_text(json.dumps(data, separators=(",", ":")) + "\n")
