"""Read-only inspection. Originals are copied only with --copy, never published."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
from datetime import datetime, timezone
from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", type=Path, required=True)
    parser.add_argument("--copy", action="store_true")
    args = parser.parse_args()
    report = {"inspected_at": datetime.now(timezone.utc).isoformat(), "content_reviewed": False, "redistribution_license": "not-verified", "files": []}
    for name in ("museos_ecuador_2019.xlsx", "directorio-nacional-de-museos-2019-ecu.pdf"):
        original = args.directory / name
        if not original.is_file():
            report["files"].append({"name": name, "available": False})
            continue
        digest = hashlib.sha256(original.read_bytes()).hexdigest()
        item = {"name": name, "available": True, "bytes": original.stat().st_size, "sha256": digest}
        if name.endswith(".xlsx"):
            workbook = load_workbook(original, read_only=True, data_only=False)
            item["sheets"] = []
            for sheet in workbook:
                rows = list(sheet.iter_rows(values_only=True))
                populated = [row for row in rows if any(v is not None for v in row)]
                item["sheets"].append({"name": sheet.title, "max_rows": sheet.max_row, "max_columns": sheet.max_column, "observed_columns": max((len(r) for r in populated),default=0), "nonempty_rows": len(populated), "data_rows_assuming_first_row_header": max(0,len(populated)-1), "headers": [str(v) if v is not None else None for v in populated[0]] if populated else []})
            workbook.close()
        if args.copy:
            dest = ROOT / "data/external" / name
            if dest.exists() and hashlib.sha256(dest.read_bytes()).hexdigest() != digest:
                raise FileExistsError(f"Refusing to overwrite different original: {dest}")
            if not dest.exists():
                shutil.copy2(original, dest)
            assert hashlib.sha256(dest.read_bytes()).hexdigest() == digest
        report["files"].append(item)
    out = ROOT / "data/manifests/external-inspection.json"
    out.parent.mkdir(parents=True,exist_ok=True)
    out.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(report,ensure_ascii=False,indent=2))


if __name__ == "__main__":
    main()
