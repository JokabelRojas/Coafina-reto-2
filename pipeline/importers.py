"""Configurable XLSX/CSV/JSON import. Full originals stay in private workspace."""
import csv
import hashlib
import json
import math
import re
import unicodedata
from datetime import date, datetime, timezone
from pathlib import Path
from openpyxl import load_workbook


def fold(value):
    value = unicodedata.normalize("NFKD",str(value or ""))
    return re.sub(r"[^a-z0-9]+"," ","".join(c for c in value if not unicodedata.combining(c)).lower()).strip()


def primitive(value):
    if isinstance(value,(datetime,date)):
        return value.isoformat()
    if isinstance(value,float) and not math.isfinite(value):
        return None
    return value


def read_rows(path, config):
    """Return exact source row numbers and original header-keyed values."""
    path=Path(path)
    header_row=config.get("header_row",1)
    if path.suffix.lower()==".xlsx":
        book=load_workbook(path,read_only=True,data_only=False)
        sheet=book[config["sheet"]] if config.get("sheet") else book.worksheets[0]
        rows=sheet.iter_rows(values_only=True)
        headers=None
        for number,row in enumerate(rows,1):
            if number<header_row:
                continue
            if number==header_row:
                headers=[str(v).strip() if v is not None else f"__column_{i+1}" for i,v in enumerate(row)]
                if len(headers)!=len(set(headers)):
                    raise ValueError("Duplicate column headers; use unambiguous mappings")
                continue
            if any(v is not None for v in row):
                yield number,{key:primitive(row[i]) if i<len(row) else None for i,key in enumerate(headers or [])}
        book.close()
    elif path.suffix.lower()==".csv":
        with path.open(encoding=config.get("encoding","utf-8-sig"),newline="") as stream:
            for _ in range(header_row-1):
                next(stream)
            reader=csv.DictReader(stream,delimiter=config.get("delimiter",","))
            for number,row in enumerate(reader,header_row+1):
                yield number,row
    elif path.suffix.lower()==".json":
        payload=json.loads(path.read_text(encoding="utf-8-sig"))
        for key in config.get("records_path",[]):
            payload=payload[key]
        if not isinstance(payload,list) or any(not isinstance(r,dict) for r in payload):
            raise ValueError("JSON records must be an array of objects")
        yield from enumerate(payload,1)
    else:
        raise ValueError("Supported input formats: .xlsx, .csv, .json")


def import_source(path, config, country_qid):
    path=Path(path)
    digest=hashlib.sha256(path.read_bytes()).hexdigest()
    now=datetime.now(timezone.utc).isoformat()
    records=[]
    issues=[]
    mapping_checked=False
    seen_ids=set()
    for row_number,original in read_rows(path,config):
        normalized={target:original.get(column) for target,column in config["fields"].items()}
        if not mapping_checked:
            absent=set(config["fields"].values())-set(original)
            if absent:
                raise ValueError(f"Missing mapped columns: {sorted(absent)}")
            mapping_checked=True
        name=normalized.get("name")
        if not name:
            issues.append({"row":row_number,"issue":"missing-name; record retained"})
        external_id=normalized.get("external_id")
        stable=str(external_id) if external_id is not None else f"row-{row_number}"
        record_id=f"{config['id']}:{stable}"
        if record_id in seen_ids:
            issues.append({"row":row_number,"issue":"duplicate-external-id; record retained separately"})
            record_id+=f"@row-{row_number}"
        seen_ids.add(record_id)
        coordinates=[]
        lat,lon=normalized.get("latitude"),normalized.get("longitude")
        if lat not in (None,"") or lon not in (None,""):
            try:
                lat,lon=float(lat),float(lon)
                if not math.isfinite(lat+lon) or not(-90<=lat<=90 and -180<=lon<=180):
                    raise ValueError("range")
                coordinates=[{"latitude":lat,"longitude":lon}]
            except (ValueError,TypeError):
                issues.append({"row":row_number,"issue":"invalid-coordinates; originals retained"})
        urls=re.findall(r"https?://[^\s|]+",str(normalized.get("source_urls") or ""))
        aliases=[str(normalized["aliases"])] if normalized.get("aliases") not in (None,"","NO") else []
        record={"id":record_id,"external_id":external_id,"source_id":config["id"],"source_family":config["family"],"kind":config["kind"],"country_qid":country_qid,
                "source_date":config.get("source_date"),"obtained_at":now,"license":config.get("license","unverified"),
                "provenance":{"file":path.name,"sha256":digest,"sheet":config.get("sheet"),"row":row_number,"page":normalized.get("page")},
                "original":original,"normalized":normalized,"name":str(name or ""),"name_key":fold(name),"aliases":aliases,
                "coordinates":coordinates,"source_urls":urls,"review_status":"pending-investigation"}
        records.append(record)
    groups={}
    for r in records:
        key=(r["name_key"],fold(r["normalized"].get("city")),fold(r["normalized"].get("province")))
        groups.setdefault(key,[]).append(r["id"])
    duplicates=[{"record_ids":ids,"status":"possible-duplicate; no merge"} for ids in groups.values() if len(ids)>1]
    return records,{"source_id":config["id"],"file":path.name,"sha256":digest,"records":len(records),"issues":issues,"possible_duplicates":duplicates,"license":config.get("license","unverified"),"kind":config["kind"]}
