"""Builds public/data/classification.json for Mapa Vivo from the curated review.

Only short factual fields of the external directories are published (name, place,
original typology, citation and page). Addresses, hours and descriptions stay out.
"""
import json, sys, importlib.util, datetime
spec = importlib.util.spec_from_file_location('curated', 'pipeline/classification_review/curated.py')
C = importlib.util.module_from_spec(spec); spec.loader.exec_module(C)
REPO = sys.argv[1] if len(sys.argv) > 1 else '.'
cands = {x['ID interno']: x for x in json.load(open('data/research/classification/sci_candidates.json'))}
SOURCE_OF = {'EC': 'EC-RED', 'PE': 'PE-GUIA', 'VE': 'VE-DIR'}
COUNTRY = {'EC': ('ec', 'Q736', 'Ecuador'), 'PE': ('pe', 'Q419', 'Perú'), 'VE': ('ve', 'Q717', 'Venezuela')}

def ev(items):
    return [{'source': C.SRC.get(s, s), 'detail': d} for s, d in items]

overrides = {}
for qid, o in C.OVERRIDES.items():
    overrides[qid] = {
        'primary_discipline': o.get('p'), 'secondary_disciplines': o.get('d', []),
        'branches': o.get('b', []), 'tags': o.get('t', []), 'multidisciplinary': bool(o.get('md')),
        'institution_type': o.get('type'), 'evidence': ev(o['ev']), 'reviewed_on': C.CONSULTED,
    }

def ent(qid, label):
    return {'qid': qid, 'label': label}

def outside(qid, es, en, des, den, types, country, territories, coord, website='', note=''):
    lat = lon = None
    rec = {
        'qid': qid, 'labels': {'es': es, 'en': en}, 'descriptions': {'es': des, 'en': den},
        'aliases': {'es': [], 'en': []}, 'scope_roots': [], 'types': [ent(*t) for t in types],
        'countries': [ent(*country)], 'territories': [ent(*t) for t in territories], 'operators': [], 'subjects': [],
        'addresses': [], 'websites': [website] if website else [], 'images': [], 'inception': [],
        'coordinates': [{'latitude': coord[1], 'longitude': coord[0], 'precision': None, 'globe': 'http://www.wikidata.org/entity/Q2'}] if coord else [],
        'claim_states': {}, 'revision_id': None, 'modified': None, 'review_status': 'unreviewed',
        'country_membership': 'search-unconfirmed', 'selection_country_qid': country[0], 'audit_status': 'outside-query', 'audit_note': note,
    }
    return rec

OUTSIDE = {
  've': [
    outside('Q3791776', 'Planetario Humboldt', 'Planetario Humboldt', None, 'national historical monument of Venezuela in Caracas', [('Q2065736', 'bien cultural')], ('Q717', 'Venezuela'), [('Q1533', 'Caracas')], (-66.8375, 10.4925), note='Planetario sin P31 planetario: fuera de la consulta oficial (propuesta MV-01).'),
    outside('Q5098175', 'Museo de los Niños', "Children's Museum of Caracas", None, 'museum in Caracas, Venezuela', [('Q157031', 'fundación')], ('Q717', 'Venezuela'), [('Q1533', 'Caracas')], (-66.90245, 10.499127), 'http://www.maravillosarealidad.com/', 'Museo de ciencia y tecnología modelado solo como «fundación».'),
    outside('Q42903146', 'Museo Angel Segundo López', None, None, 'national historical monument of Venezuela in Taratara', [('Q2065736', 'bien cultural')], ('Q717', 'Venezuela'), [], None, note='Registrado como colección natural en el directorio de Falcón; sin P31 museo.'),
  ],
  'pe': [
    outside('Q24886220', 'Museo del Desierto y Mar de Ite', None, None, None, [], ('Q419', 'Perú'), [], None, note='Ficha sin P31 (propuesta MV-02).'),
  ],
  'ec': [
    outside('Q2581892', 'Observatorio Astronómico de Quito', 'Quito Astronomical Observatory', None, None, [('Q1254933', 'observatorio astronómico')], ('Q736', 'Ecuador'), [('Q2900', 'Quito')], (-78.502583333, -0.214944444), 'https://oaq.epn.edu.ec/', 'El directorio registra su museo; la ficha no es de museo (propuesta MV-06).'),
  ],
}

omissions = []
for ext_id, p, d, md, proposed in C.OMISSIONS:
    x = cands[ext_id]; code = ext_id[:2]; cc, cq, cn = COUNTRY[code]
    omissions.append({
        'id': ext_id, 'country': cc, 'country_qid': cq, 'name': x['Nombre oficial'].replace('…', '').strip(),
        'province': x.get('Provincia o estado'), 'city': x.get('Ciudad') or x.get('Cantón o municipio'),
        'original_classification': x.get('Clasificación original'), 'source': C.SRC[SOURCE_OF[code]],
        'page': x.get('Página del PDF'), 'website': x.get('Página web'),
        'primary_discipline': p, 'secondary_disciplines': d, 'multidisciplinary': md,
        'proposed_wikidata_class': proposed, 'qid': None,
        'status': 'possible-omission', 'identity_note': C.IDENTITIES.get(ext_id, (None, 'none', 'Sin ficha tras búsqueda por etiqueta y texto completo.'))[2] or 'Sin ficha tras búsqueda por etiqueta y texto completo.',
    })

external_links = {}
for ext_id, (qid, conf, note) in C.IDENTITIES.items():
    if not qid: continue
    x = cands.get(ext_id)
    if not x: continue
    external_links.setdefault(qid, []).append({'id': ext_id, 'name': x['Nombre oficial'], 'original_classification': x.get('Clasificación original'),
        'source': C.SRC[SOURCE_OF[ext_id[:2]]], 'page': x.get('Página del PDF'), 'confidence': conf, 'note': note})

proposals = [{k: v for k, v in p.items()} | {'status': 'draft-ready-for-manual-edit', 'consulted_on': C.CONSULTED} for p in C.PROPOSALS]
out = {
    'schema_version': '1.0', 'generated_at': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'),
    'wdqs_run': C.WDQS_RUN, 'taxonomy_note': 'Taxonomía educativa propia de Mapa Vivo. No es una clasificación oficial de UNESCO ni de Wikimedia.',
    'overrides': overrides, 'external_links': external_links, 'outside_records': OUTSIDE,
    'omissions': omissions, 'proposals': proposals,
    'observations': [dict(zip(['country', 'qid', 'name', 'finding', 'action'], o)) for o in C.OBSERVATIONS],
}
json.dump(out, open(f'{REPO}/public/data/classification.json', 'w'), ensure_ascii=False, indent=1)
print('overrides', len(overrides), 'omissions', len(omissions), 'links', len(external_links), 'proposals', len(proposals))
