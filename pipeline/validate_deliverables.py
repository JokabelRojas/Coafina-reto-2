"""Execute the actual shared map/table queries; preserve validation responses."""
import json
from datetime import datetime,timezone
from urllib.parse import unquote,urlencode
from pipeline.extract import ROOT,Client,SCOPE,COUNTRIES,write_json,utcnow


def main():
    stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    folder=ROOT/'data/raw/deliverable-validation'/stamp
    folder.mkdir(parents=True)
    client=Client(folder)
    results={}
    for country in COUNTRIES:
        code=country['code']
        d=json.loads((ROOT/f'public/data/{code}.json').read_text(encoding='utf-8'))
        result={"validated_at":utcnow(),"queries":{},"queries_text":{}}
        for view in ('table','map'):
            query=unquote(d['wdqs_links'][view].split('#',1)[1])
            expected=(ROOT/f'deliverables/{code}/{view}.rq').read_text(encoding='utf-8')
            if query!=expected:
                raise ValueError(f'{code} {view}: shared link differs from saved query')
            result['queries_text'][view]=query
            print(f'Validate {code}: {view}',flush=True)
            try:
                payload=client.get(SCOPE['endpoint']+'?'+urlencode({'query':query,'format':'json'}),f'{code}-{view}','application/sparql-results+json')
                rows=payload['results']['bindings']
                ids={r['item']['value'] for r in rows}
                missing={r['item']['value'] for r in rows if 'coord' not in r}
                result['queries'][view]={"status":"validated","unique_institutions":len(ids),"without_coordinates":len(missing),"optional_coordinates":'OPTIONAL { ?item wdt:P625 ?coord }' in query,"retrieved_at":utcnow()}
            except Exception as error:
                result['queries'][view]={"status":"error","error":str(error),"retrieved_at":utcnow()}
        results[code]=result
    write_json(folder/'manifest.json',{"generated_at":utcnow(),"requests":client.requests,"countries":results})
    write_json(ROOT/'public/data/deliverables-validation.json',{"generated_at":utcnow(),"countries":results})
    print(json.dumps({code:{k:v['status'] for k,v in result['queries'].items()} for code,result in results.items()}))


if __name__=='__main__':
    main()
