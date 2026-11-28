import json, importlib.util, urllib.parse, glob, datetime
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.table import Table, TableStyleInfo
from openpyxl.formatting.rule import FormulaRule

spec = importlib.util.spec_from_file_location('curated', 'pipeline/classification_review/curated.py')
C = importlib.util.module_from_spec(spec); spec.loader.exec_module(C)
R = ''
tax = json.load(open(R + 'config/taxonomy.json'))
NAMES = {b['id']: b['name'] for b in tax['branches']} | {d['id']: d['name'] for b in tax['branches'] for d in b['disciplines']}
cls = json.load(open('data/research/classification/mv_classes.json'))
data = json.load(open(R + 'public/data/classification.json'))
cands = {x['ID interno']: x for x in json.load(open('data/research/classification/sci_candidates.json'))}
PROPS = {p['qid']: p for p in C.PROPOSALS}
CNAME = {'ec': 'Ecuador', 'pe': 'Perú', 've': 'Venezuela'}
SRCCODE = {'EC': 'EC-RED', 'PE': 'PE-GUIA', 'VE': 'VE-DIR'}
GENERIC_SIGNALS = set('Q112859116 Q105693367 Q128790800 Q137921910 Q27888295 Q5334343 Q28946327 Q27866011 Q96207040 Q6034022 Q96755274 Q47067834 Q47163995 Q15528948 Q22111683 Q17623108 Q47067496 Q47151399 Q23072880 Q18417005 Q65161205'.split())
SPECIFIC_SCI = {'Q1970365', 'Q26959059', 'Q65611482', 'Q26958726', 'Q148319', 'Q26958661', 'Q575727', 'Q4828724', 'Q18704634'}

snap = {}
for c in ['ec', 'pe', 've']:
    for r in json.load(open(R + f'public/data/{c}.json'))['records']: snap[r['qid']] = (c, r)
for c, recs in data['outside_records'].items():
    for r in recs: snap[r['qid']] = (c, r)
qid_to_ext = {}
for ext, (q, conf, note) in C.IDENTITIES.items():
    if q: qid_to_ext.setdefault(q, []).append((ext, conf, note))

def mv_text(key):
    x = cls.get(key)
    if not x: return '', '', '', ''
    prim = 'PL · Planetario' if x['pl'] else (f"{x['primaryDiscipline']} · {NAMES[x['primaryDiscipline']]}" if x['primaryDiscipline'] else (f"{x['primaryBranch']} · {NAMES[x['primaryBranch']]} (disciplina sin asignar)" if x['primaryBranch'] else ('MD · sin rama predominante' if x['md'] else 'Pendiente')))
    sec = '; '.join(f"{d} · {NAMES[d]}" for d in x['secondary'])
    attrs = ', '.join([a for a in ['PL' if x['pl'] else '', 'MD' if x['md'] else ''] if a])
    method = {'review': 'Revisión manual con evidencia', 'rules': 'Reglas documentadas', 'none': 'Sin evidencia'}[x['method']]
    return prim, sec, attrs or '—', method

def problems_for(r, in_scope):
    p = []
    types = {t['qid'] for t in r['types']}
    if not r['types']: p.append('Sin P31 (instancia de)')
    elif not in_scope and r['qid'] in GENERIC_SIGNALS: p.append('Clasificación genérica con señales científicas')
    elif not in_scope: p.append('Fuera de la consulta oficial')
    elif in_scope and not (types & SPECIFIC_SCI) and types <= {'Q588140', 'Q33506', 'Q17431399', 'Q16735822'}: p.append('Tipo científico genérico (sin subclase temática)')
    if not r['coordinates']: p.append('Sin coordenadas')
    if not r['labels'].get('es'): p.append('Sin etiqueta es')
    if not r['descriptions'].get('es'): p.append('Sin descripción es')
    if not r['descriptions'].get('en'): p.append('Sin descripción en')
    if not r['territories']: p.append('Sin entidad territorial (P131)')
    if not r['addresses']: p.append('Sin dirección (P6375)')
    if r['qid'] == 'Q133279031': p.insert(0, 'Modelado como clase (P279)')
    return p

rows = []
def add_wd(q):
    c, r = snap[q]
    in_scope = bool(r['scope_roots'])
    exts = qid_to_ext.get(q, [])
    ext_id = '; '.join(e for e, _, _ in exts)
    ext_src = '; '.join(f"{C.SRC[SRCCODE[e[:2]]]}, p. {cands[e].get('Página del PDF')}" for e, _, _ in exts if e in cands)
    ext_cls = '; '.join(str(cands[e].get('Clasificación original') or '') for e, _, _ in exts if e in cands)
    conf = '; '.join(cf for _, cf, _ in exts)
    note = ' '.join(n for _, _, n in exts if n)
    prim, sec, attrs, method = mv_text(f'{c}:{q}')
    pr = PROPS.get(q)
    obs = [o for o in C.OBSERVATIONS if q in o[1]]
    status = 'Alcance oficial' if in_scope else ('Fuera de la consulta oficial' if r.get('audit_status') == 'outside-query' else 'Inventario Wikidata (fuera del alcance)')
    rows.append(dict(pais=CNAME[c], nombre=r['labels'].get('es') or r['labels'].get('en'), qid=q, ext=ext_id or '—', fuente=ext_src or '—', cls_ext=ext_cls or '—',
        cls_wd='; '.join(t['label'] for t in r['types']) or '(sin P31)', cls_wd_q='; '.join(t['qid'] for t in r['types']) or '—', estado=status,
        coord='Sí' if r['coordinates'] else 'No', des='Sí' if r['descriptions'].get('es') else 'No', den='Sí' if r['descriptions'].get('en') else 'No',
        p131='Sí' if r['territories'] else 'No', dir='Sí' if r['addresses'] else 'No',
        problemas='; '.join(problems_for(r, in_scope)), mv=prim, mv_sec=sec, mv_attr=attrs, mv_met=method,
        propuesta=(pr['proposed'] if pr else (obs[0][4] if obs else ('Revisar clase específica con fuente externa' if q in GENERIC_SIGNALS else '—'))),
        prop_id=pr['id'] if pr else '—', conf=conf or ('—' if not exts else ''), verif=('Borrador con fuente · edición manual pendiente' if pr else 'Pendiente de fuente independiente' if q in GENERIC_SIGNALS else 'Sin acción'),
        just=(pr['why'] if pr else note or (obs[0][3] if obs else ''))))

order = []
for q, (c, r) in snap.items():
    if r['scope_roots'] or q in GENERIC_SIGNALS or q in data['overrides'] or q in qid_to_ext or r.get('audit_status'):
        order.append(q)
for q in sorted(order, key=lambda q: (snap[q][0], not snap[q][1]['scope_roots'], q not in PROPS, (snap[q][1]['labels'].get('es') or snap[q][1]['labels'].get('en') or ''))):
    add_wd(q)
for o in data['omissions']:
    x = cands[o['id']]
    prim, sec, attrs, method = mv_text(f"{o['country']}:audit-{o['id']}")
    rows.append(dict(pais=CNAME[o['country']], nombre=o['name'], qid='(sin QID)', ext=o['id'], fuente=f"{o['source']}, p. {o['page']}", cls_ext=o['original_classification'] or '—',
        cls_wd='(sin ficha)', cls_wd_q='—', estado='Posible omisión (sin ficha en Wikidata)', coord='No', des='No', den='No', p131='No', dir='No',
        problemas='Sin ficha en Wikidata', mv=prim, mv_sec=sec, mv_attr=attrs, mv_met='Revisión manual con evidencia',
        propuesta=f"Crear ficha: P31 {o['proposed_wikidata_class']}; P17; P131; P6375 desde la fuente", prop_id='—', conf='Sin ficha tras búsqueda',
        verif='Pendiente: confirmar vigencia y que no exista la ficha con otro nombre', just=o['identity_note']))

# ---------- workbook ----------
wb = Workbook()
F = 'Arial'
ROSE = '8A2846'; PINK = 'F9E1EA'; PINK2 = 'FDF2F6'; GREY = '5F6B7A'
thin = Side(style='thin', color='E7C9D4')
H = dict(font=Font(name=F, bold=True, color='FFFFFF', size=10), fill=PatternFill('solid', fgColor=ROSE), alignment=Alignment(wrap_text=True, vertical='center'))
def style_header(ws, row, ncol):
    for i in range(1, ncol + 1):
        c = ws.cell(row, i); c.font = H['font']; c.fill = H['fill']; c.alignment = H['alignment']; c.border = Border(bottom=thin)
def body(ws, r0, r1, ncol, wrap=True):
    for r in range(r0, r1 + 1):
        for i in range(1, ncol + 1):
            c = ws.cell(r, i); c.font = Font(name=F, size=9); c.alignment = Alignment(wrap_text=wrap, vertical='top'); c.border = Border(bottom=thin)
def title(ws, text, sub):
    ws['A1'] = text; ws['A1'].font = Font(name=F, bold=True, size=16, color=ROSE)
    ws['A2'] = sub; ws['A2'].font = Font(name=F, size=10, color=GREY)

# Resumen
ws = wb.active; ws.title = 'Resumen'
title(ws, 'Mapa Vivo · Matriz comparativa de museos científicos y planetarios', 'Reto 02 · Hackatón CoAfina 2026 · Ecuador, Perú y Venezuela · consulta WDQS del 28-11-2026 (UTC)')
ws['A4'] = 'Indicador'; ws['B4'] = 'Ecuador'; ws['C4'] = 'Perú'; ws['D4'] = 'Venezuela'; ws['E4'] = 'Total'; style_header(ws, 4, 5)
ind = [
  ('Instituciones en la matriz', None),
  ('Alcance oficial (museo de ciencias + planetarios)', 'Alcance oficial'),
  ('Inventario Wikidata fuera del alcance (revisadas)', 'Inventario Wikidata (fuera del alcance)'),
  ('Fichas Wikidata fuera de la consulta oficial', 'Fuera de la consulta oficial'),
  ('Posibles omisiones sin ficha en Wikidata', 'Posible omisión (sin ficha en Wikidata)'),
]
r = 5
for label, est in ind:
    ws.cell(r, 1, label)
    for j, p in enumerate(['Ecuador', 'Perú', 'Venezuela']):
        col = get_column_letter(j + 2)
        ws.cell(r, j + 2, f'=COUNTIFS(Matriz!$A:$A,"{p}")' if est is None else f'=COUNTIFS(Matriz!$A:$A,"{p}",Matriz!$I:$I,"{est}")')
    ws.cell(r, 5, f'=SUM(B{r}:D{r})'); r += 1
for label, colL, val in [('Sin coordenadas (fichas con QID)', 'J', 'No'), ('Sin descripción en español (fichas con QID)', 'K', 'No'), ('Sin entidad territorial P131 (fichas con QID)', 'M', 'No')]:
    ws.cell(r, 1, label)
    for j, p in enumerate(['Ecuador', 'Perú', 'Venezuela']):
        ws.cell(r, j + 2, f'=COUNTIFS(Matriz!$A:$A,"{p}",Matriz!${colL}:${colL},"{val}",Matriz!$C:$C,"Q*")')
    ws.cell(r, 5, f'=SUM(B{r}:D{r})'); r += 1
ws.cell(r, 1, 'Propuestas de mejora (QID + fuente)')
for j, p in enumerate(['Ecuador', 'Perú', 'Venezuela']): ws.cell(r, j + 2, f'=COUNTIFS(Propuestas!$C:$C,"{p}")')
ws.cell(r, 5, f'=SUM(B{r}:D{r})'); last = r
body(ws, 5, last, 5, wrap=False)
for rr in range(5, last + 1):
    for cc in range(2, 6): ws.cell(rr, cc).alignment = Alignment(horizontal='center')
    ws.cell(rr, 5).font = Font(name=F, size=9, bold=True)
notes = [
  'Cómo leer la matriz',
  '• Hoja «Matriz»: una fila por institución (sin duplicados). Separa la clasificación original de Wikidata, la de las fuentes externas y la clasificación educativa de Mapa Vivo.',
  '• Hoja «Propuestas»: 10 mejoras con QID, valor actual, valor propuesto, fuente independiente y justificación. Ninguna se ha editado todavía en Wikidata.',
  '• Hoja «Omisiones»: instituciones científicas documentadas en las fuentes externas sin ficha en Wikidata.',
  '• Hoja «Consultas SPARQL»: consultas de detección con enlace a Wikidata Query Service.',
  '• CN, CS, CA, CF, PL y MD son identificadores internos de Mapa Vivo: no son QID ni una clasificación oficial de UNESCO o Wikimedia.',
  '• Los conteos de esta hoja son fórmulas sobre las demás hojas: se actualizan si el equipo cambia un estado.',
]
for i, t in enumerate(notes):
    c = ws.cell(last + 2 + i, 1, t); c.font = Font(name=F, size=10, bold=(i == 0), color=ROSE if i == 0 else '333333')
ws.column_dimensions['A'].width = 58
for col in 'BCDE': ws.column_dimensions[col].width = 13

# Matriz
ws = wb.create_sheet('Matriz')
cols = [('País', 11, 'pais'), ('Institución', 34, 'nombre'), ('QID', 12, 'qid'), ('ID fuente externa', 11, 'ext'), ('Fuente externa y página', 30, 'fuente'),
        ('Clasificación fuente externa (original)', 24, 'cls_ext'), ('Clasificación Wikidata actual (P31)', 26, 'cls_wd'), ('QID de clase actual', 16, 'cls_wd_q'),
        ('Estado en la consulta', 22, 'estado'), ('Coordenadas', 10, 'coord'), ('Descripción es', 10, 'des'), ('Descripción en', 10, 'den'), ('Entidad territorial', 10, 'p131'), ('Dirección', 10, 'dir'),
        ('Problemas detectados', 36, 'problemas'), ('Mapa Vivo: principal', 26, 'mv'), ('Mapa Vivo: disciplinas secundarias', 30, 'mv_sec'), ('Atributos PL / MD', 9, 'mv_attr'), ('Método de clasificación', 18, 'mv_met'),
        ('Mejora propuesta para Wikidata', 40, 'propuesta'), ('ID propuesta', 9, 'prop_id'), ('Confianza de identidad', 12, 'conf'), ('Estado de verificación', 24, 'verif'), ('Justificación / nota', 44, 'just')]
ws.append([c[0] for c in cols]); style_header(ws, 1, len(cols)); ws.row_dimensions[1].height = 42
for row in rows: ws.append([row[c[2]] for c in cols])
body(ws, 2, len(rows) + 1, len(cols))
for i, (_, w, _) in enumerate(cols, 1): ws.column_dimensions[get_column_letter(i)].width = w
for r in range(2, len(rows) + 2):
    q = ws.cell(r, 3).value
    if isinstance(q, str) and q.startswith('Q'):
        ws.cell(r, 3).hyperlink = f'https://www.wikidata.org/wiki/{q}'; ws.cell(r, 3).font = Font(name=F, size=9, color='1D4ED8', underline='single')
ws.freeze_panes = 'C2'; ws.auto_filter.ref = f'A1:{get_column_letter(len(cols))}{len(rows)+1}'
n = len(rows) + 1
ws.conditional_formatting.add(f'J2:N{n}', FormulaRule(formula=['J2="No"'], fill=PatternFill('solid', fgColor='FDE2E2'), font=Font(name=F, color='8A1C1C')))
ws.conditional_formatting.add(f'I2:I{n}', FormulaRule(formula=['I2="Alcance oficial"'], fill=PatternFill('solid', fgColor='E3F4E8')))
ws.conditional_formatting.add(f'I2:I{n}', FormulaRule(formula=['LEFT(I2,8)="Posible "'], fill=PatternFill('solid', fgColor='FDE8E8')))
ws.conditional_formatting.add(f'I2:I{n}', FormulaRule(formula=['LEFT(I2,5)="Fuera"'], fill=PatternFill('solid', fgColor='FFF1D6')))
ws.conditional_formatting.add(f'U2:U{n}', FormulaRule(formula=['LEFT(U2,3)="MV-"'], fill=PatternFill('solid', fgColor=PINK), font=Font(name=F, bold=True, color=ROSE)))

# Propuestas
ws = wb.create_sheet('Propuestas')
pc = [('ID', 8), ('QID', 12), ('País', 10), ('Institución', 30), ('Propiedad', 18), ('Valor actual', 28), ('Valor propuesto', 38), ('Problema detectado', 34), ('Fuente independiente', 44), ('Enlace de la fuente', 30), ('Justificación', 44), ('Mapa Vivo', 18), ('Efecto en las consultas', 20), ('Prioridad', 9), ('Estado', 22), ('Revisor/a', 14), ('Fecha de edición en Wikidata', 14)]
ws.append([c[0] for c in pc]); style_header(ws, 1, len(pc)); ws.row_dimensions[1].height = 32
for p in C.PROPOSALS:
    ws.append([p['id'], p['qid'], CNAME[p['country']], p['name'], p['prop'], p['current'], p['proposed'], p['problem'], p['source'], p['url'] or '(fuente impresa; página citada)', p['why'], p['mv'], p['impact'], p['priority'], 'Borrador · edición manual pendiente', '', ''])
body(ws, 2, len(C.PROPOSALS) + 1, len(pc))
for i, (_, w) in enumerate(pc, 1): ws.column_dimensions[get_column_letter(i)].width = w
for r in range(2, len(C.PROPOSALS) + 2):
    q = ws.cell(r, 2).value; ws.cell(r, 2).hyperlink = f'https://www.wikidata.org/wiki/{q}'; ws.cell(r, 2).font = Font(name=F, size=9, color='1D4ED8', underline='single')
    u = ws.cell(r, 10).value
    if u.startswith('http'): ws.cell(r, 10).hyperlink = u; ws.cell(r, 10).font = Font(name=F, size=9, color='1D4ED8', underline='single')
    for cc in (16, 17): ws.cell(r, cc).fill = PatternFill('solid', fgColor='FFF7D6')
ws.freeze_panes = 'C2'
r = len(C.PROPOSALS) + 3
ws.cell(r, 1, 'Completar a mano: las columnas «Revisor/a» y «Fecha de edición en Wikidata» (fondo amarillo) cuando una persona del equipo haga y revise la edición. Ejemplo: «J. Rojas» · «2026-11-29».').font = Font(name=F, size=9, italic=True, color=GREY)

# Omisiones
ws = wb.create_sheet('Omisiones')
oc = [('ID fuente', 10), ('País', 10), ('Institución (según la fuente)', 40), ('Provincia o estado', 16), ('Ciudad o cantón', 16), ('Tipología original', 28), ('Fuente', 40), ('Página', 7), ('Mapa Vivo: principal', 28), ('Mapa Vivo: secundarias', 28), ('MD', 5), ('Clase sugerida para la ficha nueva', 32), ('Nota de identidad', 40), ('Estado', 26)]
ws.append([c[0] for c in oc]); style_header(ws, 1, len(oc)); ws.row_dimensions[1].height = 32
for o in data['omissions']:
    prim, sec, attrs, _ = mv_text(f"{o['country']}:audit-{o['id']}")
    ws.append([o['id'], CNAME[o['country']], o['name'], o['province'], o['city'], o['original_classification'], o['source'], o['page'], prim, sec, 'Sí' if o['multidisciplinary'] else '', o['proposed_wikidata_class'], o['identity_note'], 'Posible omisión · verificar vigencia'])
body(ws, 2, len(data['omissions']) + 1, len(oc))
for i, (_, w) in enumerate(oc, 1): ws.column_dimensions[get_column_letter(i)].width = w
ws.freeze_panes = 'D2'; ws.auto_filter.ref = f'A1:{get_column_letter(len(oc))}{len(data["omissions"])+1}'

# Consultas
ws = wb.create_sheet('Consultas SPARQL')
qs = [('01-museos-genericos-con-senales-cientificas.rq', 'Museos fuera de la jerarquía científica con señales temáticas en etiqueta/descripción', '21 fichas (28-11-2026)'),
      ('02-alcance-oficial-sin-coordenadas.rq', 'Alcance oficial sin P625 (siguen en la tabla)', 'Según la captura del proyecto: EC 1 · PE 3 · VE 3'),
      ('03-completitud-marco-estermann.rq', 'Completitud de cada ficha: país, etiquetas y descripciones es/en, P131, dirección, coordenadas, tipo específico', 'Ver columnas J–N de «Matriz»'),
      ('04-planetarios-y-observatorios-fuera-del-alcance.rq', 'Planetarios/observatorios que no son instancia de planetario', '8 fichas; Planetario Humboldt (Q3791776)'),
      ('05-instancias-modeladas-como-clase.rq', 'Instituciones con P279 hacia la jerarquía de museo', '1 ficha: Museo Yavarí (Q133279031)'),
      ('06-fichas-sin-instancia-de.md', 'Búsqueda CirrusSearch: museos con P17 y sin P31', 'Q24886220, Q31871570, Q106205136'),
      ('07-alcance-oficial-con-planetarios-mapa.rq', 'Mapa del alcance oficial (museo de ciencias + planetarios) de los tres países', 'EC 2 · PE 14 · VE 7')]
ws.append(['Archivo', 'Qué detecta', 'Resultado', 'Abrir en Wikidata Query Service']); style_header(ws, 1, 4)
for f, what, res in qs:
    path = R + 'queries/audit/' + f
    link = ''
    if f.endswith('.rq'): link = 'https://query.wikidata.org/#' + urllib.parse.quote(open(path).read(), safe='')
    ws.append([f'queries/audit/{f}', what, res, 'Abrir consulta' if link else 'Ver archivo (búsqueda de Wikidata)'])
    if link: ws.cell(ws.max_row, 4).hyperlink = link; ws.cell(ws.max_row, 4).font = Font(name=F, size=9, color='1D4ED8', underline='single')
body(ws, 2, ws.max_row, 4)
for i, w in enumerate([46, 60, 34, 26], 1): ws.column_dimensions[get_column_letter(i)].width = w
for r in range(2, ws.max_row + 1):
    if ws.cell(r, 4).hyperlink: ws.cell(r, 4).font = Font(name=F, size=9, color='1D4ED8', underline='single')

# Nota WikiProject
ws = wb.create_sheet('Nota WikiProject')
note = open('pipeline/classification_review/nota_wikiproject.txt').read().split('\n')
for i, line in enumerate(note, 1):
    c = ws.cell(i, 1, line); c.font = Font(name=F, size=10, bold=(i == 1), color=ROSE if i == 1 else '222222'); c.alignment = Alignment(wrap_text=True, vertical='top')
ws.column_dimensions['A'].width = 120

# Taxonomía
ws = wb.create_sheet('Taxonomía Mapa Vivo')
ws.append(['ID', 'Nombre', 'Rama', 'Color', 'Icono (Lucide)']); style_header(ws, 1, 5)
for b in tax['branches']:
    ws.append([b['id'], b['name'], b['id'], b['color'], b['icon']])
    for d in b['disciplines']: ws.append([d['id'], d['name'], b['id'], b['color'] + ' (heredado)', d['icon']])
for c in tax['complementary']: ws.append([c['id'], c['name'], '—', c['color'], c['icon']])
body(ws, 2, ws.max_row, 5, wrap=False)
for r in range(2, ws.max_row + 1):
    hexv = str(ws.cell(r, 4).value)[1:7]
    ws.cell(r, 4).fill = PatternFill('solid', fgColor=hexv); ws.cell(r, 4).font = Font(name=F, size=9, color='FFFFFF', bold=True)
    if len(str(ws.cell(r, 1).value)) == 2:
        for cc in (1, 2, 3, 5): ws.cell(r, cc).font = Font(name=F, size=9, bold=True)
for i, w in enumerate([8, 42, 8, 18, 18], 1): ws.column_dimensions[get_column_letter(i)].width = w
ws.cell(ws.max_row + 2, 1, tax['note']).font = Font(name=F, size=9, italic=True, color=GREY)

# Fuentes y método
ws = wb.create_sheet('Fuentes y método')
lines = [('Fuentes', ''), ('Wikidata (CC0)', 'WDQS y API wbgetentities/CirrusSearch, consultadas el 28-11-2026 (UTC) desde el navegador. Capturas del proyecto: 27-11-2026.'),
         (C.SRC['EC-RED'], 'Excel del equipo museos_ecuador_2019.xlsx (175 fichas, página del PDF por registro).'),
         (C.SRC['PE-GUIA'], 'Excel del equipo museos_peru_2023.xlsx (385 fichas, página del PDF por registro; cruce RMI).'),
         (C.SRC['VE-DIR'], 'Excel del equipo museos_venezuela_ICOM.xlsx (48 entradas de Falcón, Carabobo y Guárico; nombres truncados conservados).'),
         ('Fuentes web independientes', 'La Patilla (14-10-2023); Escuela Politécnica Nacional (carta 2021); Gutiérrez Ramos, revista Sciéndo (UNT); VTV / DPL News (2023); INCN; Segovia et al. (Dialnet). Consultadas el 27-11-2026.'),
         ('', ''), ('Método', ''),
         ('1. Selección', 'Filtro de los tres Excel por tipología científica y por palabras clave en el nombre: 100 candidatos.'),
         ('2. Identidad', 'Búsqueda de cada candidato en Wikidata por etiqueta y texto completo; decisión manual (alta / media / sin ficha). No se fusionan homónimos de otras ciudades.'),
         ('3. Comparación', 'Clase P31 actual frente a la tipología de la fuente; se marca genérico cuando P31 es solo «museo» o un tipo no temático.'),
         ('4. Detección', 'Consultas SPARQL de la hoja «Consultas SPARQL» sobre los tres países.'),
         ('5. Clasificación Mapa Vivo', 'Reglas documentadas (clase de Wikidata o tipología externa → disciplina) y revisión manual con evidencia. Si no hay evidencia, la disciplina queda sin asignar.'),
         ('6. Propuestas', 'Se eligieron 10 casos con fuente independiente y efecto visible en las consultas. Edición manual en Wikidata pendiente; cada edición debe citar la fuente con P854/P248.'),
         ('', ''), ('Límites', 'Las fuentes externas son históricas (2019 y 2023): falta confirmar vigencia. Venezuela solo cubre tres estados. No se infieren coordenadas de nombres ni direcciones.')]
for a, b in lines:
    ws.append([a, b])
    if a in ('Fuentes', 'Método', 'Límites'): ws.cell(ws.max_row, 1).font = Font(name=F, bold=True, size=11, color=ROSE)
    else: ws.cell(ws.max_row, 1).font = Font(name=F, size=9, bold=True)
    ws.cell(ws.max_row, 2).font = Font(name=F, size=9); ws.cell(ws.max_row, 2).alignment = Alignment(wrap_text=True, vertical='top'); ws.cell(ws.max_row, 1).alignment = Alignment(wrap_text=True, vertical='top')
ws.column_dimensions['A'].width = 44; ws.column_dimensions['B'].width = 110

for s in wb.worksheets: s.sheet_view.showGridLines = False
wb['Resumen'].sheet_properties.tabColor = ROSE
out = 'deliverables/matriz/Matriz_comparativa_Mapa_Vivo.xlsx'; wb.save(out); print(out, len(rows), 'filas')
