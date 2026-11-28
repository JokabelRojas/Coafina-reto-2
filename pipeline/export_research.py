"""Export the actual local workspace for a researcher, never into public/."""
import csv
import json
from pipeline.extract import ROOT,write_json,utcnow


FIELDS=['id','qid','institution_name','external_id','property','current_value','proposed_value','source_urls','evidence','justification','status','reviewer','reviewed_at','identity_confirmed','independent_source_confirmed','source_content_checked','review_history','provenance','source_date','proposed_class_qid','source_family','match_id']
STRUCTURED={'current_value','proposed_value','source_urls','review_history','provenance','source_date','proposed_class_qid'}


def main():
    d=json.loads((ROOT/'data/research/ec.app.json').read_text(encoding='utf-8'))
    out=ROOT/'output/research'
    out.mkdir(parents=True,exist_ok=True)
    write_json(out/'candidates.json',{'schema_version':'2.0','country_code':'ec','exported_at':utcnow(),'notice':'Automatic candidates; identities and evidence pending human review','proposals':d['proposals']})
    with (out/'candidates.csv').open('w',encoding='utf-8-sig',newline='') as stream:
        writer=csv.DictWriter(stream,fieldnames=FIELDS);writer.writeheader()
        for proposal in d['proposals']:
            row={}
            for field in FIELDS:
                value=proposal.get(field)
                if field in STRUCTURED:value=json.dumps(value,ensure_ascii=False)
                elif isinstance(value,bool):value=str(value).lower()
                elif isinstance(value,str) and value.startswith(('=','+','-','@','\t','\r','\n')):value="'"+value
                row[field]=value
            writer.writerow(row)
    uncertain=[m for m in d['matches'] if m['rank']==1 and (m['status']=='needs-evidence' or m['contradictions'])]
    write_json(out/'uncertain-cases.json',{'generated_at':utcnow(),'status':'automatic-cases; human review pending','cases':uncertain})
    write_json(out/'import-reports.json',{'generated_at':utcnow(),'sources':d['reports']})
    (out/'heritage-note-draft.txt').write_text(f"Mapa Vivo — WikiProject Heritage institutions\nBORRADOR, NO ENVIADO\n\nZona: Ecuador.\nCapturas y consultas originales conservadas.\nFuentes importadas: 175 registros del directorio, 148 del RMI, 175 del cruce previo y 12 de selección operativa. No son 510 instituciones únicas.\nCandidatos automáticos de mejora: {len(d['proposals'])}. Verificados por decisión humana: 0.\nCasos dudosos automáticos: {len(uncertain)}. Revisión humana pendiente.\n\nEl directorio y el RMI comparten procedencia institucional. No se consideran dos corroboraciones independientes. Debe distinguirse un museo de la institución que lo alberga. Los nombres por sí solos no confirman identidad.\n\nPropuestas verificadas, justificaciones finales, prueba educativa y contribuciones del equipo: pendientes de completar. No se han realizado ediciones automáticas. La licencia de redistribución de los directorios no se ha verificado. Datos de Wikidata CC0.\n",encoding='utf-8')
    with (out/'user-test-template.csv').open('w',encoding='utf-8-sig',newline='') as stream:
        writer=csv.writer(stream);writer.writerow(['Participante anónimo','Tarea','Resultado','Dificultades','Comentarios','Mejora identificada'])
        for task in ['Seleccionar un país','Encontrar una institución por temática científica','Consultar ficha y fuente','Encontrar un registro sin coordenadas en tabla','Comprender una posible mejora','Preparar un borrador local de contribución']:writer.writerow(['',task,'','','',''])
    with (out/'team-contributions-template.csv').open('w',encoding='utf-8-sig',newline='') as stream:
        writer=csv.writer(stream);writer.writerow(['Responsabilidad','Integrante','Contribución real','Evidencia','Estado'])
        for role in ['Verificación e investigación','Educación y prueba con usuarios','Diseño','Implementación','Integración y documentación']:writer.writerow([role,'','','','pendiente de documentar'])
    print(f"Exported {len(d['proposals'])} candidates and {len(uncertain)} uncertain automatic cases to output/research; 0 human verifications.")


if __name__=='__main__':main()
