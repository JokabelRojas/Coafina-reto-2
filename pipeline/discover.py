"""Bounded official Wikidata search outside the downloaded cohort. No matches confirmed."""
import json
import re
from datetime import datetime,timezone
from urllib.parse import urlencode
from pipeline.extract import ROOT,Client,SCOPE,write_json,utcnow
from pipeline.normalize import normalize_entity


def main():
    workspace=json.loads((ROOT/"data/research/ec.app.json").read_text(encoding="utf-8"))
    selection=[r for r in workspace["records"] if r["kind"]=="operational-selection"]
    stamp=datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    directory=ROOT/"data/raw/research-search"/stamp
    directory.mkdir(parents=True)
    client=Client(directory)
    ids=set()
    searches=[]
    for i,r in enumerate(selection):
        name=r["name"]
        print(f"Search: {name}",flush=True)
        payload=client.get(SCOPE["entityEndpoint"]+"?"+urlencode({"action":"wbsearchentities","search":name,"language":"es","uselang":"es","limit":5,"type":"item","format":"json"}),f"search-{i:02}")
        found=[e["id"] for e in payload.get("search",[])]
        if not found and '(' in name:
            shorter=re.sub(r"\s*\([^)]*\)","",name).strip()
            payload=client.get(SCOPE["entityEndpoint"]+"?"+urlencode({"action":"wbsearchentities","search":shorter,"language":"es","uselang":"es","limit":5,"type":"item","format":"json"}),f"search-{i:02}-without-acronym")
            found=[e["id"] for e in payload.get("search",[])]
        ids.update(found)
        searches.append({"external_id":r["id"],"query":name,"ids":found})
    entities=client.entities(ids,"entities")
    related_ids={c["mainsnak"]["datavalue"]["value"]["id"] for e in entities.values() for p in ("P31","P17","P131","P137","P921") for c in e.get("claims",{}).get(p,[]) if c.get("mainsnak",{}).get("datavalue",{}).get("type")=="wikibase-entityid"}
    related=client.entities(related_ids,"related")
    taxonomy={}
    base=json.loads((ROOT/"public/data/ec.json").read_text(encoding="utf-8"))
    classification_file=ROOT/base["manifest_path"]
    for row in json.loads((classification_file.parent/"classifications.json").read_text(encoding="utf-8"))["results"]["bindings"]:
        taxonomy.setdefault(row["class"]["value"].rsplit('/',1)[-1],set()).add(row["root"]["value"].rsplit('/',1)[-1])
    records=[]
    for qid,e in entities.items():
        roots=set()
        for c in e.get("claims",{}).get("P31",[]):
            cls=c.get("mainsnak",{}).get("datavalue",{}).get("value",{}).get("id")
            roots.update(taxonomy.get(cls,set()))
        record=normalize_entity(e,related,roots,"Q736")
        record["discovery_method"]="name-search; country and identity not confirmed"
        record["entity_role"]="class" if e.get("claims",{}).get("P279") else "instance-candidate"
        # Preserve the fact that this was not selected by the geographic query.
        record["country_membership"]="search-unconfirmed"
        records.append(record)
    write_json(ROOT/"public/data/ec.supplemental.json",{"schema_version":"1.0","generated_at":utcnow(),"records":records,"notice":"Wikidata search candidates, not part of the country's validated inventory. No automatic merging."})
    write_json(directory/"manifest.json",{"generated_at":utcnow(),"requests":client.requests,"searches":searches,"records":len(records)})
    print(f"Saved {len(records)} search candidates; identities remain unconfirmed")


if __name__=="__main__":
    main()
