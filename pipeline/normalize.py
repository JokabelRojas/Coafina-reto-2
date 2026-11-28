"""Normalize entity snapshots without flattening multivalued claims."""
import math
import re

QID = re.compile(r"^Q[1-9][0-9]*$")
PROPERTIES = {"types": "P31", "countries": "P17", "territories": "P131",
              "addresses": "P6375", "websites": "P856", "images": "P18",
              "inception": "P571", "operators": "P137", "subjects": "P921"}


def best_claims(entity, prop):
    claims = [c for c in entity.get("claims", {}).get(prop, []) if c.get("rank") != "deprecated"]
    preferred = [c for c in claims if c.get("rank") == "preferred"]
    return preferred or claims


def values(entity, prop):
    result = []
    for claim in best_claims(entity, prop):
        snak = claim.get("mainsnak", {})
        if snak.get("snaktype") != "value":
            continue
        value = snak.get("datavalue", {}).get("value")
        if value is not None and value not in result:
            result.append(value)
    return result


def label(entity, lang="es"):
    return entity.get("labels", {}).get(lang, {}).get("value")


def normalize_entity(entity, related, roots, country_qid):
    qid = entity["id"]
    if not QID.fullmatch(qid):
        raise ValueError(f"Invalid QID: {qid}")
    record = {"qid": qid, "labels": {l: label(entity, l) for l in ("es", "en")},
              "descriptions": {l: entity.get("descriptions", {}).get(l, {}).get("value") for l in ("es", "en")},
              "aliases": {l: [x["value"] for x in entity.get("aliases", {}).get(l, [])] for l in ("es", "en")},
              "scope_roots": sorted(roots), "coordinates": [], "claim_states": {},
              "revision_id": entity.get("lastrevid"), "modified": entity.get("modified"),
              "review_status": "unreviewed", "selection_country_qid": country_qid}
    for field, prop in PROPERTIES.items():
        items = values(entity, prop)
        if field in ("types", "countries", "territories", "operators", "subjects"):
            items = [{"qid": v["id"], "label": label(related.get(v["id"], {})) or label(related.get(v["id"], {}), "en") or v["id"]}
                     for v in items if isinstance(v, dict) and "id" in v]
        record[field] = items
        record["claim_states"][prop] = sorted({c.get("mainsnak", {}).get("snaktype", "unknown") for c in best_claims(entity, prop)}) or ["no_statement"]
    for coord in values(entity, "P625"):
        lat, lon = coord.get("latitude"), coord.get("longitude")
        if coord.get("globe") != "http://www.wikidata.org/entity/Q2":
            continue
        if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
            continue
        if math.isfinite(lat) and math.isfinite(lon) and -90 <= lat <= 90 and -180 <= lon <= 180:
            record["coordinates"].append({"latitude": lat, "longitude": lon, "precision": coord.get("precision"), "globe": coord["globe"]})
    record["claim_states"]["P625"] = sorted({c.get("mainsnak", {}).get("snaktype", "unknown") for c in best_claims(entity, "P625")}) or ["no_statement"]
    record["country_membership"] = "declared" if any(c["qid"] == country_qid for c in record["countries"]) else "territorial-query"
    return record


def geojson(records):
    return {"type": "FeatureCollection", "features": [
        {"type": "Feature", "id": f"{r['qid']}:{n}", "properties": {"qid": r["qid"], "name": r["labels"]["es"] or r["labels"]["en"] or r["qid"], "scope_roots": r["scope_roots"]},
         "geometry": {"type": "Point", "coordinates": [c["longitude"], c["latitude"]]}}
        for r in records for n, c in enumerate(r["coordinates"])]}
