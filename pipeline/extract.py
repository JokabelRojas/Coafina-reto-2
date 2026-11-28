"""Run: python -m pipeline.extract [--country ec|ve|pe] [--refresh].

Original responses and exact queries are immutable per run. A failed run does
not replace the published catalog; status records distinguish failure/absence.
"""
import argparse
import csv
import hashlib
import json
import os
from pathlib import Path
import time
from datetime import datetime, timezone
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, quote
from urllib.request import Request, urlopen
from pipeline.normalize import normalize_entity, geojson

ROOT = Path(__file__).resolve().parents[1]
SCOPE = json.loads((ROOT / "config/scope.json").read_text(encoding="utf-8"))
COUNTRIES = json.loads((ROOT / "config/countries.json").read_text(encoding="utf-8"))


def utcnow():
    return datetime.now(timezone.utc).isoformat()


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, path)


class Client:
    def __init__(self, run_dir):
        self.run_dir = run_dir
        self.last = 0.0
        self.requests = []

    def get(self, url, name, accept="application/json"):
        time.sleep(max(0, 1.2 - (time.monotonic() - self.last)))
        for attempt in range(3):
            self.last = time.monotonic()
            try:
                req = Request(url, headers={"Accept": accept, "User-Agent": SCOPE["userAgent"]})
                with urlopen(req, timeout=85) as response:
                    raw = response.read()
                payload = json.loads(raw)
                if "error" in payload:
                    raise ValueError(f"API error: {payload['error']}")
                path = self.run_dir / f"{name}.json"
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(raw)
                self.requests.append({"name": name, "url": url, "retrieved_at": utcnow(), "sha256": hashlib.sha256(raw).hexdigest()})
                return payload
            except (HTTPError, URLError, TimeoutError) as exc:
                retryable = not isinstance(exc, HTTPError) or exc.code in (429, 500, 502, 503, 504)
                if not retryable or attempt == 2:
                    raise
                delay = min(30, 3 * 2 ** attempt)
                if isinstance(exc, HTTPError):
                    retry = exc.headers.get("Retry-After")
                    if retry and retry.isdigit():
                        delay = int(retry)
                        if delay > 60:
                            raise RuntimeError(f"Retry-After={delay}s; retry explicitly later") from exc
                print(f"Retry {name}: {exc}; waiting {delay}s", flush=True)
                time.sleep(delay)

    def query(self, name, country, item_ids=None):
        query = (ROOT / f"queries/{name}.rq").read_text(encoding="utf-8").replace("__COUNTRY__", country["qid"])
        if "__ITEMS__" in query:
            query = query.replace("__ITEMS__", " ".join(f"wd:{q}" for q in sorted(item_ids or [])))
        (self.run_dir / f"{name}.rq").write_text(query, encoding="utf-8")
        print(f"SPARQL {country['code']}: {name}", flush=True)
        result = self.get(SCOPE["endpoint"] + "?" + urlencode({"query": query, "format": "json"}), name, "application/sparql-results+json")
        if not isinstance(result.get("results", {}).get("bindings"), list):
            raise ValueError("Invalid SPARQL response; not an empty result")
        return result["results"]["bindings"], query

    def entities(self, ids, prefix):
        result = {}
        ids = sorted(set(ids))
        for offset in range(0, len(ids), 40):
            batch = ids[offset:offset + 40]
            print(f"Entities {prefix}: {offset + 1}-{offset + len(batch)}/{len(ids)}", flush=True)
            url = SCOPE["entityEndpoint"] + "?" + urlencode({"action": "wbgetentities", "ids": "|".join(batch), "format": "json", "languages": "es|en", "props": "labels|descriptions|aliases|claims|info"})
            payload = self.get(url, f"{prefix}-{offset // 40:03}")
            entities = payload.get("entities", {})
            if any(q not in entities or "missing" in entities[q] for q in batch):
                raise ValueError("Missing entity in API response; refuse partial catalog")
            result.update(entities)
        return result


def qid(binding):
    return binding["value"].rsplit("/", 1)[-1]


def extract(country, refresh=False):
    code = country["code"]
    catalog_path = ROOT / f"public/data/{code}.json"
    status_path = ROOT / f"public/data/{code}.status.json"
    if catalog_path.exists() and not refresh:
        print(f"{code}: reusing published snapshot; use --refresh to query", flush=True)
        return True
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    run_dir = ROOT / f"data/raw/wikidata/{code}/{stamp}"
    run_dir.mkdir(parents=True, exist_ok=False)
    client = Client(run_dir)
    manifest = {"schema_version": "1.0", "pipeline_version":"0.1.0", "dataset_id": f"{code}-{stamp}", "country_qid": country["qid"], "started_at": utcnow(), "endpoint": SCOPE["endpoint"], "status": "running"}
    try:
        rows, table = client.query("scientific-table", country)
        inventory, _ = client.query("museum-inventory", country)
        generics, _ = client.query("generic-museums", country)
        counts, _ = client.query("counts-by-type", country, {qid(r["item"]) for r in rows})
        client.query("classifications", country)
        roots = {}
        for row in rows:
            roots.setdefault(qid(row["item"]), set()).add(qid(row["root"]))
        ids = {qid(r["item"]) for r in rows + inventory}
        entities = client.entities(ids, "institutions")
        related_ids = {v["mainsnak"]["datavalue"]["value"]["id"] for e in entities.values() for p in ("P31", "P17", "P131", "P137", "P921") for v in e.get("claims", {}).get(p, []) if v.get("mainsnak", {}).get("datavalue", {}).get("type") == "wikibase-entityid"}
        related = client.entities(related_ids, "related")
        records = [normalize_entity(e, related, roots.get(q, set()), country["qid"]) for q, e in sorted(entities.items())]
        if len(records) != len(ids):
            raise ValueError("Entity count mismatch")
        published = utcnow()
        envelope = {"schema_version": "1.0", "dataset_id": manifest["dataset_id"], "generated_at": published, "country_qid": country["qid"], "source": "Wikidata", "license": "CC0-1.0", "manifest_path": f"data/raw/wikidata/{code}/{stamp}/manifest.json", "records": records}
        links = {}
        for key, content in (("table", table), ("map", table.replace("#defaultView:Table", "#defaultView:Map"))):
            links[key] = "https://query.wikidata.org/#" + quote(content, safe="")
            (run_dir / f"scientific-{key}.rq").write_text(content, encoding="utf-8")
        totals = {"total": len(records), "scientific": len(roots), "with_coordinates": sum(bool(r["coordinates"]) for r in records), "without_coordinates": sum(not r["coordinates"] for r in records), "generic_candidates": len({qid(r['item']) for r in generics})}
        envelope["counts"] = totals
        envelope["wdqs_links"] = links
        envelope["type_counts"] = [{"qid": qid(r["type"]), "label": r.get("typeLabel", r["type"])["value"], "count": int(r["count"]["value"])} for r in counts]
        manifest.update(status="success", finished_at=published, counts=totals, requests=client.requests)
        write_json(run_dir / "manifest.json", manifest)
        write_json(ROOT / f"data/normalized/{manifest['dataset_id']}.json", envelope)
        write_json(ROOT / f"public/data/{code}.geojson", geojson(records))
        write_json(catalog_path, envelope)
        write_json(status_path, {"status": "success", "last_attempt_at": published, "dataset_id": manifest["dataset_id"], "error": None})
        export_dir = ROOT / f"deliverables/{code}"
        export_dir.mkdir(parents=True, exist_ok=True)
        write_json(export_dir / "wdqs-links.json", links)
        with (export_dir / "counts.csv").open("w", encoding="utf-8-sig", newline="") as out:
            writer = csv.DictWriter(out, fieldnames=["qid", "label", "count"])
            writer.writeheader()
            writer.writerows(envelope["type_counts"])
        for name in ("table", "map"):
            (export_dir / f"{name}.rq").write_text((run_dir / f"scientific-{name}.rq").read_text(encoding="utf-8"), encoding="utf-8")
        print(f"{code}: {json.dumps(totals)}", flush=True)
        return True
    except Exception as exc:
        manifest.update(status="error", finished_at=utcnow(), error=f"{type(exc).__name__}: {exc}", requests=client.requests)
        write_json(run_dir / "manifest.json", manifest)
        write_json(status_path, {"status": "error", "last_attempt_at": utcnow(), "error": manifest["error"], "retained_snapshot": catalog_path.exists()})
        print(f"{code}: ERROR {manifest['error']}", flush=True)
        return False


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--country", choices=[c["code"] for c in COUNTRIES])
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    selected = [c for c in COUNTRIES if not args.country or c["code"] == args.country]
    outcomes = [extract(c, args.refresh) for c in selected]
    raise SystemExit(0 if all(outcomes) else 1)


if __name__ == "__main__":
    main()
