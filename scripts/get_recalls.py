"""Builds data/recalls-1.js and data/recalls-2.js from FDA's public device recall file.

Download and unzip https://download.open.fda.gov/device/enforcement/device-enforcement-0001-of-0001.json.zip
then run: python3 scripts/get_recalls.py device-enforcement-0001-of-0001.json 20260101
"""
import json, re, sys
from pathlib import Path

LIMIT = 6000  # Longer code lists are cut and marked, and a cut recall never returns "clear".

def main(path, since):
    source = json.load(open(path))
    rows = []
    for r in source["results"]:
        if r["status"] != "Ongoing" or r["report_date"] < since:
            continue
        tidy = lambda s: re.sub(r"\s+", " ", re.sub("[ÂÃ¿\u00a0\ufffd]+", " ", s or "")).strip()
        codes = tidy(r["code_info"])
        row = {"id": r["recall_number"], "cls": r["classification"], "firm": tidy(r["recalling_firm"]), "date": r["report_date"],
               "product": tidy(r["product_description"])[:900], "reason": tidy(r["reason_for_recall"])[:420], "codes": codes[:LIMIT]}
        if len(codes) > LIMIT:
            row["cut"] = 1
        rows.append(row)
    rows.sort(key=lambda r: (r["date"], r["id"]), reverse=True)
    out = Path(__file__).resolve().parent.parent / "data"
    half = len(rows) // 2
    dump = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    meta = {"updated": source["meta"]["last_updated"], "since": since}
    (out / "recalls-1.js").write_text(f"window.RECALL_META={dump(meta)};window.RECALLS={dump(rows[:half])};\n")
    (out / "recalls-2.js").write_text(f"window.RECALLS.push(...{dump(rows[half:])});\n")
    print(len(rows), "ongoing recalls,", sum("cut" in r for r in rows), "cut")

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "20260101")
