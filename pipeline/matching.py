"""Explainable candidate generation; no automatic identity confirmations."""
import hashlib
import math
import re
from urllib.parse import urlparse
from rapidfuzz.fuzz import WRatio, ratio, token_sort_ratio
from pipeline.importers import fold


def distance_km(a,b):
    lat1,lat2=map(math.radians,(a["latitude"],b["latitude"]))
    dlat=lat2-lat1
    dlon=math.radians(b["longitude"]-a["longitude"])
    h=math.sin(dlat/2)**2+math.cos(lat1)*math.cos(lat2)*math.sin(dlon/2)**2
    return 6371*2*math.asin(min(1,math.sqrt(h)))


def domain(value):
    value=str(value or "").strip()
    if not value:
        return None
    return urlparse(value if "://" in value else "https://"+value).hostname


def candidate(external, wd):
    n=external["normalized"]
    ext_names=[external["name"],*external.get("aliases",[])]
    wd_names=[v for v in wd["labels"].values() if v]+wd["aliases"]["es"]+wd["aliases"]["en"]
    common={"museo","museos","de","del","la","el","las","los","y","en"}
    def informative(value):
        return " ".join(t for t in fold(value).split() if t not in common)
    name=max((.55*token_sort_ratio(informative(a),informative(b))+.45*WRatio(fold(a),fold(b)) for a in ext_names for b in wd_names),default=0)
    signals=[{"field":"name","score":round(name,1),"external":external["name"],"wikidata":wd["labels"]["es"] or wd["labels"]["en"],"meaning":"text similarity, not identity proof"}]
    conflicts=[]
    if external.get("kind")=="operational-selection" and re.search(r"no todo el instituto|se incluye el museo",str(n.get("evidence") or ""),re.I):
        conflicts.append({"field":"institutional-scope","meaning":"Source distinguishes a museum unit from the parent institute. Do not classify or merge the entire institute as the museum."})
    corroboration=0
    score=name*.7
    country_values={c["qid"] for c in wd["countries"]}
    if country_values:
        if external["country_qid"] in country_values:
            signals.append({"field":"country","meaning":"same country; weak contextual signal"})
            score+=5
        else:
            conflicts.append({"field":"country","external":external["country_qid"],"wikidata":sorted(country_values)})
            score-=35
    territories=[fold(t["label"]) for t in wd["territories"]]
    for field,weight in (("city",10),("province",5)):
        value=re.sub(r"\s*\(ECU\)","",str(n.get(field) or ""),flags=re.I)
        if value and any(ratio(fold(value),t)>=92 for t in territories):
            signals.append({"field":field,"external":value,"meaning":"compatible administrative name; hierarchy may differ"})
            score+=weight
            corroboration+=1
    ext_domain=domain(n.get("website"))
    if ext_domain and any(domain(w)==ext_domain for w in wd["websites"]):
        signals.append({"field":"website","external":ext_domain,"meaning":"shared domain; may belong to several institutions"})
        score+=10
        corroboration+=1
    address=str(n.get("address") or "")
    if address and wd["addresses"]:
        similarity=max(WRatio(fold(address),fold(a["text"])) for a in wd["addresses"])
        if similarity>=88:
            signals.append({"field":"address","score":round(similarity,1),"meaning":"similar address"})
            score+=10
            corroboration+=1
        elif similarity<45:
            conflicts.append({"field":"address","meaning":"different text; may reflect a historical relocation"})
    if external["coordinates"] and wd["coordinates"]:
        km=min(distance_km(a,b) for a in external["coordinates"] for b in wd["coordinates"])
        signals.append({"field":"coordinates","distance_km":round(km,3)})
        if km<1:
            score+=15
            corroboration+=1
        elif km>20:
            conflicts.append({"field":"coordinates","meaning":"distant locations; check dates and branches"})
    operators=" ".join(t["label"] for t in wd.get("operators",[]))
    if n.get("operator") and operators and WRatio(fold(n["operator"]),fold(operators))>90:
        signals.append({"field":"operator","meaning":"similar administrator text"})
        score+=5
        corroboration+=1
    if name<70 and corroboration<2:
        return None
    return {"id":"match-"+hashlib.sha256((external["id"]+":"+wd["qid"]).encode()).hexdigest()[:16],"external_id":external["id"],"qid":wd["qid"],"name_score":round(name,1),"score":round(max(0,min(100,score)),1),"signals":signals,"contradictions":conflicts,"corroborating_signals":corroboration,"status":"probable-match" if name>=86 and corroboration and not conflicts else "needs-evidence","identity_confirmed":False}


def compare(records,wd_records):
    matches=[]
    unmatched=[]
    for external in records:
        found=[m for wd in wd_records if (m:=candidate(external,wd))]
        found.sort(key=lambda m:(-m["score"],-m["name_score"],m["qid"]))
        if not found:
            unmatched.append(external["id"])
        for position,m in enumerate(found[:3],1):
            m["rank"]=position
            matches.append(m)
    return matches,unmatched
