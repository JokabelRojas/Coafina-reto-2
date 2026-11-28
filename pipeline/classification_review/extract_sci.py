import openpyxl,glob,json,re,unicodedata,sys
def fold(s): return unicodedata.normalize('NFD',str(s or '')).encode('ascii','ignore').decode().lower()
KW=r'cienc|natural|paleont|planetar|astronom|observator|zoolog|botan|herbar|entomolog|geolog|mineral|biolog|biodivers|medic|tecnolog|fisic|quimic|oceanograf|malacolog|ornitolog|ictiolog|ecolog|ambient|agua|electric|energia|petrol|ferrocar|ferrovi|aviacion|aeronaut|naval|cerebro|anatom|farmac|meteor|interactiv|dinosaur|fosil|megafauna|selva|amazon.*natural|jardin'
out=[]
for f in sorted(glob.glob('' + (__import__('os').environ.get('MV_EXCEL_DIR','data/research/excel')) + '/*.xlsx')):
    wb=openpyxl.load_workbook(f,read_only=True,data_only=True);ws=wb.worksheets[0]
    rows=list(ws.iter_rows(values_only=True));h=list(rows[0])
    for r in rows[1:]:
        d=dict(zip(h,r))
        if not d.get('ID interno'):continue
        cls=fold(d.get('Clasificación original'));name=fold(d.get('Nombre oficial'));desc=fold(d.get('Descripción'))
        sci_cls=bool(re.search(r'cienc|natural|paleont|tecnolog',cls))
        sci_name=bool(re.search(KW,name))
        if sci_cls or sci_name or d.get('Relevancia para el reto') in ('Selección preliminar','Revisar'):
            d['_sci_cls']=sci_cls;d['_sci_name']=sci_name
            out.append({k:(v if not isinstance(v,(int,float)) or k!='Descripción' else v) for k,v in d.items()})
json.dump(out,open('data/research/classification/sci_candidates.json','w'),ensure_ascii=False,default=str,indent=1)
for d in out: print(d['ID interno'],'|',d['Nombre oficial'],'|',d['Clasificación original'],'|',d.get('Ciudad') or d.get('Cantón o municipio'),'|',d.get('Provincia o estado'),'|',d.get('Relevancia para el reto'),'|C' if d['_sci_cls'] else '','N' if d['_sci_name'] else '')
print(len(out))
