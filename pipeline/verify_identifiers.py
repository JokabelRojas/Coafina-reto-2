"""Read the official API to verify the configured classes, countries and properties."""
from pathlib import Path
from datetime import datetime, timezone
from urllib.parse import urlencode
from pipeline.extract import Client, ROOT, SCOPE, write_json

EXPECTED = {
    "Q736": "Ecuador", "Q717": "Venezuela", "Q419": "Peru",
    "Q33506": "museum", "Q588140": "science museum", "Q148319": "planetarium",
    "P31": "instance of", "P279": "subclass of", "P17": "country",
    "P131": "located in the administrative territorial entity", "P625": "coordinate location",
    "P6375": "street address", "P856": "official website", "P18": "image",
}


def main():
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    run_dir = ROOT / "data/raw/identifiers" / stamp
    run_dir.mkdir(parents=True)
    client = Client(run_dir)
    url = SCOPE["entityEndpoint"] + "?" + urlencode({"action":"wbgetentities","ids":"|".join(EXPECTED),"format":"json","languages":"en|es","props":"labels|datatype|info"})
    payload = client.get(url,"identifiers")
    checks = []
    for qid, expected in EXPECTED.items():
        entity = payload["entities"][qid]
        observed = entity.get("labels",{}).get("en",{}).get("value")
        checks.append({"id":qid,"expected_en":expected,"observed_en":observed,"match":observed == expected,"datatype":entity.get("datatype"),"revision_id":entity.get("lastrevid")})
    write_json(ROOT/"data/manifests/identifier-verification.json",{"verified_at":datetime.now(timezone.utc).isoformat(),"raw_directory":str(run_dir.relative_to(ROOT)).replace('\\','/'),"requests":client.requests,"checks":checks})
    for check in checks:
        print(f"{check['id']}: {check['observed_en']} ({'OK' if check['match'] else 'REVIEW'})")
    raise SystemExit(0 if all(c["match"] for c in checks) else 1)


if __name__ == "__main__":
    main()
