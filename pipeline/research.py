"""Local research: python -m pipeline.research --directory <originals folder>.
Never copies restricted original content into public/.
"""
import argparse
import hashlib
import json
from pathlib import Path
from pipeline.extract import ROOT, utcnow, write_json
from pipeline.importers import import_source, fold
from pipeline.matching import compare


def classification_for(theme):
    text=fold(theme)
    for word,qid in (("paleont","Q65611482"),("planetario","Q148319"),("historia natural","Q1970365"),("zoolog","Q26959059"),("medicina","Q26958986")):
        if word in text:
            return qid
    return "Q588140" if text else None


def generate_proposals(selection,matches,wd_by_qid):
    proposals=[]
    for external in selection:
        top=next((m for m in matches if m["external_id"]==external["id"] and m["rank"]==1),None)
        if not top or top["name_score"]<90 or top["contradictions"]:
            continue
        wd=wd_by_qid[top["qid"]]
        n=external["normalized"]
        suggested=[]
        if not wd["scope_roots"]:
            proposed=classification_for(n.get("theme"))
            if proposed:
                suggested.append(("P31",[t["qid"] for t in wd["types"]],proposed,"La selección operativa sugiere añadir esta clasificación temática, conservando otras declaraciones. Deben comprobarse identidad, naturaleza institucional y temática con evidencia independiente."))
        for prop,current,value in (("P6375",wd["addresses"],n.get("address")),("P856",wd["websites"],n.get("website")),("label:es",wd["labels"]["es"],external["name"]),("P131",wd["territories"],n.get("city"))):
            if not current and value:
                suggested.append((prop,current,value,"Valor no disponible en la captura. El dato externo puede ser histórico; confirmar identidad, vigencia y evidencia antes de proponer una edición."))
        for prop,current,value,reason in suggested:
            key=f"{external['id']}:{wd['qid']}:{prop}"
            proposals.append({"id":"proposal-"+hashlib.sha256(key.encode()).hexdigest()[:16],"qid":wd["qid"],"institution_name":wd["labels"]["es"] or wd["labels"]["en"] or external["name"],"external_id":external["id"],"match_id":top["id"],"property":prop,"current_value":current,"proposed_value":value,"proposed_class_qid":value if prop=="P31" else None,"source_urls":external["source_urls"],"evidence":n.get("evidence") or "","justification":reason,"source_family":external["source_family"],"source_date":external["source_date"],"provenance":external["provenance"],"status":"automatic-candidate","reviewer":"","reviewed_at":None,"review_history":[],"identity_confirmed":False,"independent_source_confirmed":False,"source_content_checked":False})
    return proposals


def build(directory):
    config=json.loads((ROOT/"config/imports/ecuador.json").read_text(encoding="utf-8"))
    records=[]
    reports=[]
    for source in config["sources"]:
        path=directory/source["file"]
        if not path.exists():
            reports.append({"source_id":source["id"],"available":False,"error":"Original not available"})
            continue
        imported,report=import_source(path,source,config["country_qid"])
        records.extend(imported)
        reports.append(report)
    checks_path=ROOT/'data/research/source-checks.json'
    if checks_path.exists():
        checks=json.loads(checks_path.read_text(encoding='utf-8')).get('records',{})
        for record in records:
            if record['id'] in checks:
                record['normalized']['consulted_facts']=checks[record['id']]
    wd=json.loads((ROOT/"public/data/ec.json").read_text(encoding="utf-8"))["records"]
    supplement=ROOT/"public/data/ec.supplemental.json"
    if supplement.exists():
        known={r["qid"] for r in wd}
        wd.extend(r for r in json.loads(supplement.read_text(encoding="utf-8"))["records"] if r["qid"] not in known and r.get("entity_role")!="class")
    candidates=[r for r in records if r["kind"]!="derived-analysis"]
    matches,unmatched=compare(candidates,wd)
    selection=[r for r in records if r["kind"]=="operational-selection"]
    proposals=generate_proposals(selection,matches,{r["qid"]:r for r in wd})
    findings=[]
    for m in matches:
        if m["rank"]!=1:
            continue
        ext=next(r for r in records if r["id"]==m["external_id"])
        w=next(r for r in wd if r["qid"]==m["qid"])
        for field,prop in (("coordinates","P625"),("countries","P17"),("territories","P131"),("addresses","P6375")):
            if not w[field]:
                findings.append({"external_id":ext["id"],"qid":w["qid"],"property":prop,"kind":"unavailable-value","status":"automatic-alert","match_id":m["id"]})
        if ext.get("normalized",{}).get("address") and w["addresses"]:
            if fold(ext["normalized"]["address"]) not in {fold(a["text"]) for a in w["addresses"]}:
                findings.append({"external_id":ext["id"],"qid":w["qid"],"property":"P6375","kind":"text-discrepancy","status":"needs-evidence","external_value":ext["normalized"]["address"],"wikidata_value":w["addresses"],"match_id":m["id"]})
        for lang in ("es","en"):
            for field in ("labels","descriptions"):
                if not w[field][lang]:
                    findings.append({"external_id":ext["id"],"qid":w["qid"],"property":f"{field}:{lang}","kind":"unavailable-text","status":"automatic-alert","match_id":m["id"]})
        if ext["kind"]=="operational-selection" and not w["scope_roots"] and not m["contradictions"] and m["name_score"]>=90:
            findings.append({"external_id":ext["id"],"qid":w["qid"],"property":"P31","kind":"possible-scientific-omission","status":"needs-evidence","match_id":m["id"]})
    full={"schema_version":"2.0","generated_at":utcnow(),"country_qid":"Q736","privacy":"local-research-only","records":records,"matches":matches,"unmatched":unmatched,"proposals":proposals,"findings":findings,"reports":reports}
    write_json(ROOT/"data/research/ec.full.json",full)
    # Deliberately exclude all unmapped original columns (RMI includes contacts).
    view={**full,"records":[{k:v for k,v in r.items() if k!="original"} for r in records]}
    write_json(ROOT/"data/research/ec.app.json",view)
    summary={"generated_at":full["generated_at"],"sources":[{k:v for k,v in r.items() if k not in ("issues","possible_duplicates")} for r in reports],"source_records":len(records),"directory_records":sum(r["kind"]=="directory" for r in records),"selection_records":len(selection),"matches":len(matches),"unmatched_records":len(unmatched),"automatic_proposals":len(proposals),"verified_proposals":0,"license":"external-content-not-cleared","note":"Counts are source rows, not confirmed unique institutions. Directory and RMI share institutional provenance; matches are unconfirmed."}
    write_json(ROOT/"data/manifests/research-summary.json",summary)
    print(json.dumps(summary,ensure_ascii=True,indent=2))
    return full


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory",type=Path,required=True)
    args=parser.parse_args()
    build(args.directory)


if __name__=="__main__":
    main()
