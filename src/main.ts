import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './styles.css';
import './research.css';
import './taxonomy.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import type {} from 'leaflet.markercluster';
import { externalCatalog } from './domain/external-catalog';
import { themesOf,themeLabels,keyOf,distanceKm,areaRecords,applyLayers } from './domain/catalog';
import type { Filters } from './domain/catalog';
import type { CatalogRecord } from './domain/types';
import type { ResearchWorkspace } from './domain/research';
import { isVerified } from './domain/research';
import { loadResearch,loadSupplemental,mergeProposals,loadValidation } from './repositories/research';
import { mountResearch } from './ui/research-panel';
import { detailHTML } from './ui/institution-detail';
import { commonsPhoto } from './repositories/commons';
import countriesConfig from '../config/countries.json';
import scopeConfig from '../config/scope.json';
import type { Country, Institution, LoadResult } from './domain/types';
import { csvValue, filterRecords, isGeneric, isScientific, missingFields, nameOf, safeWebUrl } from './domain/catalog';
import { loadCountry } from './repositories/wikidata';
import { loadClassification, auditRecords } from './repositories/classification';
import type { ClassificationFile } from './repositories/classification';
import { classify, emptyTaxonomyFilter, hasTaxonomyFilter, matchesTaxonomy, taxonomyCounts, serializeTaxonomyFilter, parseTaxonomyFilter } from './domain/taxonomy';
import type { Classification } from './domain/taxonomy';
import { taxonomy, tx, lookup } from './domain/taxonomy-config';
import { markerHTML, chipsCompact, legendHTML, filterPanelHTML, statsHTML, detailBlockHTML, auditLabel, lucide } from './ui/taxonomy-ui';

const countries: Country[] = countriesConfig;
const app = document.querySelector<HTMLDivElement>('#app')!;
const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const icons: Record<string, string> = {
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a20 20 0 0 1 0 18 20 20 0 0 1 0-18Z"/>',
  map: '<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16"/>',
  audit: '<path d="M9 4H5v17h14V4h-4M9 3h6v4H9zM8 12h8m-8 4h5"/>',
  proposals: '<path d="M8 15a7 7 0 1 1 8 0l-1 2H9l-1-2Zm1 5h6m-5 3h4"/>',
  community: '<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M17 5a3 3 0 0 1 0 6m1 4a5 5 0 0 1 3 5"/>',
  book: '<path d="M12 5C9 3 5 3 2 4v16c3-1 7-1 10 1 3-2 7-2 10-1V4c-3-1-7-1-10 1Zm0 0v16"/>',
  search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/>',
};
const icon = (name: string) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[name] || icons.globe}</svg>`;
const date = (value: string) => new Date(value).toLocaleString('es-EC', {dateStyle:'medium', timeStyle:'short', timeZone:'America/Guayaquil'});
const statusLabel = (result?: LoadResult): string => result?.dataset ? `${result.dataset.counts.scientific} en el alcance científico` : result ? 'Captura no disponible' : 'Comprobando captura…';
let allLoads: Record<string, LoadResult> = {};
let activeCountry: Country | undefined;
let activeLoad: LoadResult | undefined;
let map: L.Map | undefined;
let markers: L.MarkerClusterGroup | undefined;
let research:ResearchWorkspace|null=null;
let supplemental:Institution[]=[];
let markerIndex=new Map<string,L.Marker[]>();
let areaOnly=false;
let panelCollapsed=false;
let userLocation:{latitude:number;longitude:number}|null=null;
let sortByDistance=false;
let layers={science:true,external:true,generic:false,verified:true,inventory:false,audit:true};
let classificationFile:ClassificationFile|null=null;
let audit:CatalogRecord[]=[];
let txFilter=emptyTaxonomyFilter();
const txExpanded=new Set<string>();
let legendHidden=new Set<string>();
const classCache=new Map<string,Classification>();
let lastCounts:Record<string,number>={};
let initialBounds:L.LatLngBoundsExpression|null=null;
let selecting=false;
let contributionTarget:string|null=null;
let contributionName='';
let validation:Awaited<ReturnType<typeof loadValidation>>=null;
let homeWorkspace:ResearchWorkspace|null=null;
const reducedMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
function favorites():Set<string>{try{return new Set(JSON.parse(localStorage.getItem('mapa-vivo-favorites')||'[]'));}catch{return new Set();}}

let selected: string | null = null;
let detailTrigger: HTMLElement | null = null;
let section = 'explore';
let tableView = false;
let mobileView = 'map';
let sequence = 0;
let filters:Filters = { search: '', scope: 'science', type: '', info: '' };

function brand() { return `<span class="brand-symbol">${icon('globe')}</span><span>mapa<span class="brand-light">vivo</span></span>`; }
function destroyMap() { map?.remove(); map = undefined; markers = undefined; }
function updateURL() {
  const p = new URLSearchParams();
  if (activeCountry) p.set('country', activeCountry.code);
  if (section !== 'explore') p.set('section', section);
  if (tableView) p.set('view', 'table');
  for (const [key, value] of Object.entries(filters)) if (value && !(key === 'scope' && value === 'science')) p.set(key, value);
  if (selected) p.set('institution', selected);
  p.set('layers',Object.entries(layers).filter(([,enabled])=>enabled).map(([key])=>key).join(','));
  const txs=serializeTaxonomyFilter(txFilter);if(txs)p.set('tx',txs);if(txFilter.mode==='and')p.set('txm','and');if(legendHidden.size)p.set('lh',[...legendHidden].join(','));
  if(areaOnly)p.set('area','1');
  if(areaOnly&&map){const b=map.getBounds();p.set('bbox',[b.getSouth(),b.getWest(),b.getNorth(),b.getEast()].map(n=>n.toFixed(5)).join(','));}
  history.replaceState(null, '', `${location.pathname}${p.size ? '?' + p : ''}`);
}

function home() {
  sequence++;
  destroyMap(); activeCountry = undefined; selected = null;
  history.replaceState(null, '', location.pathname);
  app.innerHTML = `<div class="home">
    <header class="home-header"><a class="brand" href="./" aria-label="Mapa Vivo, inicio">${brand()}</a><span class="open-label">CONOCIMIENTO ABIERTO · LATINOAMÉRICA</span><a href="#method" id="about-link">Acerca del proyecto</a></header>
    <main id="main" class="home-main">
      <section class="home-intro"><div class="eyebrow"><span class="small-orbit"></span> UNA REGIÓN, MUCHAS FORMAS DE DESCUBRIR</div><h1>La ciencia tiene<br>un lugar.<br><em>Encuéntralo.</em></h1><p>Explora museos científicos y planetarios de Latinoamérica. Descubre sus historias y ayúdanos a mejorar el conocimiento abierto.</p><div class="intro-credit">${icon('globe')} Datos de Wikidata <span>·</span> Un proyecto para CoAfina</div>
      <div class="orbital-art" aria-hidden="true"><div class="orbit orbit-one"></div><div class="orbit orbit-two"></div><div class="planet-grid">${icon('globe')}</div><span class="satellite">✦</span></div></section>
      <section class="country-selection" aria-labelledby="choose-country"><div class="eyebrow">ELIGE DÓNDE EXPLORAR</div><h2 id="choose-country">Tu próximo descubrimiento</h2><p class="muted">Comienza por un país. Cada dato es un punto de partida.</p><div class="country-cards">${countries.map(c => `<button class="country-card" data-country="${c.code}"><span class="country-art art-${c.code}" aria-hidden="true"><span class="country-code">${esc(c.code.toUpperCase())}</span>${icon('pin')}</span><span class="country-card-body"><strong>${esc(c.name)}</strong><span class="country-stats" id="stats-${c.code}">${statusLabel(allLoads[c.code])}</span><span class="country-facts">Directorio externo: ${c.code==='ec'&&homeWorkspace?'importado localmente · 175 + 148 registros':c.externalDirectory === 'available-unreviewed' ? 'originales disponibles · uso local' : 'pendiente'}<br>Auditoría verificada: ${c.verifiedAudit ? 'disponible' : 'pendiente'}</span></span><span class="country-action">Explorar</span></button>`).join('')}</div><p class="source-note">${icon('audit')} Las capturas conservan sus fechas y fuentes. Una ausencia de datos no equivale a una ausencia de instituciones.</p></section>
    </main><footer class="home-footer"><span>Ciencia, educación y patrimonio para todas las personas.</span><span>Prototipo de investigación · Sin ediciones automáticas en Wikidata</span></footer></div>`;
  document.querySelectorAll<HTMLButtonElement>('[data-country]').forEach(b => b.onclick = () => { filters = {search:'',scope:'science',type:'',info:''}; txFilter=emptyTaxonomyFilter();legendHidden=new Set(); tableView = false; section = 'explore'; void openCountry(b.dataset.country!); });
  document.querySelector('#about-link')!.addEventListener('click', e => {e.preventDefault(); section = 'method'; void openCountry('ec');});
}

async function openCountry(code: string) {
  const country = countries.find(c => c.code === code);
  if (!country) { home(); return; }
  const token = ++sequence;
  destroyMap(); activeCountry = country; activeLoad = undefined;
  app.innerHTML = `<main id="main" class="loading"><div class="brand">${brand()}</div><h1>Cargando ${esc(country.name)}</h1><p>Abriendo la captura de Wikidata…</p></main>`;
  const [load,workspace,extra,checks,cls] = await Promise.all([allLoads[code] || loadCountry(country),loadResearch(code),loadSupplemental(code),loadValidation(code),loadClassification()]);
  if (sequence !== token) return;
  allLoads[code] = load; activeLoad = load; research=workspace;supplemental=extra;validation=checks;classificationFile=cls;audit=load.dataset?auditRecords(cls,code,country.qid):[];classCache.clear();if(code==='ec')homeWorkspace=workspace;
  renderShell();
}

const sections = [
  ['explore','map','Explorar'], ['audit','audit','Auditoría'], ['proposals','proposals','Propuestas de mejora'], ['community','community','Participación ciudadana'], ['review','audit','Revisión local'], ['method','book','Metodología y entregables'],
];
function renderShell() {
  destroyMap();
  const c = activeCountry!;
  app.innerHTML = `<div class="workspace"><header class="app-header"><button class="brand brand-button" id="home" aria-label="Volver a selección de país">${brand()}</button><span class="header-divider"></span><span class="header-caption">Explorador de ciencia y conocimiento abierto</span><label class="country-switch">${icon('globe')}<span class="sr-only">Seleccionar país</span><select id="country-switch">${countries.map(x => `<option value="${x.code}" ${x.code === c.code ? 'selected' : ''}>${x.name}</option>`).join('')}</select></label><span class="prototype-label">PROTOTIPO</span></header>
      <nav class="rail" aria-label="Secciones">${sections.map(([id, symbol, label]) => `<button data-section="${id}" class="rail-button ${section === id ? 'active' : ''}" aria-label="${label}" title="${label}" ${section === id ? 'aria-current="page"' : ''}>${icon(symbol)}<span>${id === 'proposals' ? 'Propuestas' : id === 'community' ? 'Participar' : id === 'method' ? 'Método' : label}</span></button>`).join('')}<span class="rail-bottom">CC0<br>Wikidata</span></nav><main id="main" class="workspace-main"></main></div>`;
  document.querySelector<HTMLButtonElement>('#home')!.onclick = home;
  document.querySelector<HTMLSelectElement>('#country-switch')!.onchange = e => {selected = null; filters = {search:'',scope:'science',type:'',info:''};txFilter=emptyTaxonomyFilter();legendHidden=new Set();initialBounds=null;areaOnly=false; void openCountry((e.target as HTMLSelectElement).value);};
  document.querySelectorAll<HTMLButtonElement>('[data-section]').forEach(b => b.onclick = () => { section = b.dataset.section!; renderShell(); });
  if (section === 'explore') renderExplorer(); else renderSection();
  updateURL();
}

function snapshotNotice() {
  const load = activeLoad!;
  if (!load.dataset) return `<div role="alert" class="notice error"><strong>Captura de Wikidata no disponible</strong><p>${esc(load.status?.error || load.error || 'La extracción todavía no se ha realizado.')}</p><p>No se puede inferir cuántas instituciones existen. Ejecuta el proceso de extracción documentado y recarga la página.</p></div>`;
  if (load.status?.status === 'error') return `<div role="alert" class="notice warning"><strong>La última actualización falló.</strong> Se conserva la captura válida del ${esc(date(load.dataset.generated_at))}.</div>`;
  return '';
}

function renderExplorer() {
  const d = activeLoad!.dataset;
  const types = new Map<string,string>();
  d?.records.forEach(r => r.types.forEach(t => types.set(t.qid, t.label)));
  document.querySelector('#main')!.innerHTML = `<div class="explorer">
    <aside class="results-panel" aria-label="Búsqueda e instituciones"><div class="panel-heading"><div class="eyebrow">EXPLORAR ${esc(activeCountry!.name.toUpperCase())}</div><h1>Espacios para descubrir</h1><p class="muted">Museos, ciencia y nuevas perspectivas.</p></div>
    <label class="search-box">${icon('search')}<span class="sr-only">Buscar por nombre o QID</span><input id="search" type="search" placeholder="Busca una institución o QID" value="${esc(filters.search)}" autocomplete="off"></label>
    <div class="filters"><label>Alcance<select id="scope"><option value="science">Alcance oficial del reto</option><option value="expanded">Ciencia ampliada · oficial + posibles omisiones</option><option value="all">Todo el inventario de museos</option><option value="research">Otros museos para investigar</option></select></label><label>Clasificación<select id="type"><option value="">Todas las clasificaciones</option>${[...types.entries()].sort((a,b) => a[1].localeCompare(b[1],'es')).map(([id,label]) => `<option value="${id}">${esc(label)}</option>`).join('')}</select></label><label>Disponibilidad de información<select id="info"><option value="">Todos los registros</option><option value="no-coordinates">Sin coordenadas</option><option value="no-description">Sin descripción en español</option><option value="no-address">Sin dirección</option><option value="no-country">Sin país declarado</option><option value="generic">Clasificación genérica, por revisar</option></select></label></div>
    <div class="results-heading"><span id="result-count" role="status" aria-live="polite"></span><button id="reset" class="text-button">Limpiar filtros</button></div><div id="results-list" class="results-list"></div>
    <div class="data-credit">${icon('globe')}<span>${d ? `Wikidata · CC0<br>Captura: ${esc(date(d.generated_at))} (Quito)` : 'Sin captura válida disponible'}</span></div></aside>
    <section class="explorer-canvas" aria-label="Mapa y tabla de instituciones"><div class="canvas-toolbar"><div class="view-switch" role="group" aria-label="Vista de resultados"><button id="map-view" class="${!tableView ? 'selected' : ''}">${icon('map')} Mapa</button><button id="table-view" class="${tableView ? 'selected' : ''}">${icon('table')} Tabla</button></div><button class="secondary-button" id="export">Descargar CSV</button></div>
    <div class="snapshot-notice">${snapshotNotice()}</div><div id="map" class="map-container" ${tableView ? 'hidden' : ''} aria-label="Mapa interactivo de ${esc(activeCountry!.name)}"></div><div id="table-container" class="table-container" ${!tableView ? 'hidden' : ''}></div><div id="map-summary" class="map-summary"></div><div id="detail" class="detail-panel" hidden></div><div id="tile-error" class="tile-error" role="status" hidden>La cartografía no está respondiendo. Puedes consultar la tabla y las fichas.</div>
    </section><button id="mobile-toggle" class="mobile-toggle">Ver listado</button></div>`;
  document.querySelector<HTMLInputElement>('#search')!.oninput = e => {filters.search = (e.target as HTMLInputElement).value; updateResults();};
  for (const key of ['scope','type','info'] as const) {
    const el = document.querySelector<HTMLSelectElement>(`#${key}`)!;
    el.value = filters[key];
    el.onchange = () => { filters[key] = el.value; if (key === 'scope') {filters.type = ''; document.querySelector<HTMLSelectElement>('#type')!.value = '';} updateResults(); };
  }
  document.querySelector<HTMLButtonElement>('#reset')!.onclick = () => {filters = {search:'',scope:'science',type:'',info:''}; txFilter=emptyTaxonomyFilter();legendHidden=new Set(); selected = null; renderShell();};
  document.querySelector<HTMLButtonElement>('#map-view')!.onclick = () => setView(false);
  document.querySelector<HTMLButtonElement>('#table-view')!.onclick = () => setView(true);
  document.querySelector<HTMLButtonElement>('#export')!.onclick = exportCSV;
  document.querySelector<HTMLButtonElement>('#mobile-toggle')!.onclick = () => {
    mobileView = mobileView === 'map' ? 'list' : 'map';
    document.querySelector('.explorer')!.classList.toggle('show-list', mobileView === 'list');
    document.querySelector('#mobile-toggle')!.textContent = mobileView === 'list' ? 'Ver mapa / tabla' : 'Ver listado';
    map?.invalidateSize();
  };
  if (mobileView === 'list') { document.querySelector('.explorer')!.classList.add('show-list'); document.querySelector('#mobile-toggle')!.textContent = 'Ver mapa / tabla'; }
  document.querySelector('.explorer')!.classList.toggle('table-mode',tableView);
  initMap(); enhanceExplorer(); updateResults(true);
  if (selected && allRecords().some(r => keyOf(r) === selected)) openDetail(selected, false);
}

const themeSymbol=(theme:string)=>({astronomy:'✦',technology:'⚛',paleontology:'⌁',natural:'❋',biodiversity:'♧',medicine:'✚',environment:'≈',other:'◇',research:'▣'}[theme]||'◇');
function bindMarkerKey(marker:L.Marker,record:CatalogRecord){
  const node=marker.getElement();if(!node||node.dataset.keyboardBound)return;node.dataset.keyboardBound='true';
  node.setAttribute('aria-label',nameOf(record));
  node.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();openDetail(keyOf(record));}});
}
function revealMarker(id:string){
  const marker=markerIndex.get(id)?.[0];if(!marker||!markers||!map)return;
  selecting=true;
  markers.zoomToShowLayer(marker,()=>{
    if(!map){selecting=false;return;}
    marker.getElement()?.classList.add('selected-marker');
    if(reducedMotion())map.setView(marker.getLatLng(),Math.max(map.getZoom(),13),{animate:false});
    else map.flyTo(marker.getLatLng(),Math.max(map.getZoom(),13),{duration:.6});
    setTimeout(()=>{selecting=false;},700);
  });
}
function enhanceExplorer(){
  const input=document.querySelector<HTMLInputElement>('#search')!;
  input.placeholder='Nombre, ciudad, temática o QID';input.setAttribute('list','institution-suggestions');
  const suggestions=new Set(allRecords().flatMap(r=>[nameOf(r),...r.aliases.es,...r.aliases.en,...r.territories.map(t=>t.label),'external_city'in r?r.external_city||'':'']).filter(Boolean));
  input.insertAdjacentHTML('afterend',`<datalist id="institution-suggestions">${[...suggestions].map(s=>`<option value="${esc(s)}"></option>`).join('')}</datalist>`);
  document.querySelector('#scope')!.insertAdjacentHTML('beforeend','<option value="external">Selección científica externa</option>');
  document.querySelector('#info')!.insertAdjacentHTML('beforeend','<option value="favorites">Mis favoritos</option>');
  document.querySelector<HTMLSelectElement>('#scope')!.value=filters.scope;
  document.querySelector('.filters')!.insertAdjacentHTML('beforeend',`<label>Procedencia<select id="source"><option value="">Todas las fuentes activas</option><option value="wikidata">Wikidata</option><option value="external">Selección externa</option></select></label><label>Revisión<select id="review"><option value="">Todos los estados</option><option value="pending">Investigación externa pendiente</option><option value="verified">Propuestas verificadas localmente</option></select></label>`);
  for(const field of ['source','review'] as const){const el=document.querySelector<HTMLSelectElement>('#'+field)!;el.value=filters[field]||'';el.onchange=()=>{filters[field]=el.value;updateResults();};}
  document.querySelector('.filters')!.insertAdjacentHTML('afterend',`<details class="tx-filter-details" open><summary>${lucide('Layers',15)} Ramas y disciplinas</summary><div id="tx-filter-panel"></div></details><details class="tx-stats-details"><summary>${lucide('ChartColumn',15)} Estadísticas</summary><div id="tx-stats"></div></details>`);
  if(matchMedia('(max-width:760px)').matches)document.querySelector<HTMLDetailsElement>('.tx-filter-details')!.open=false;
  renderTaxonomyPanel();
  const canvas=document.querySelector('.explorer-canvas')!;
  canvas.insertAdjacentHTML('beforeend',`<details class="map-layers"><summary>Capas y procedencia</summary><div>${Object.entries({science:'Ciencia según Wikidata',external:'Selección externa · por revisar',generic:'Genéricos · inventario por revisar',audit:'Posibles omisiones y propuestas (auditoría)',verified:'Propuestas verificadas localmente',inventory:'Inventario general de investigación'}).map(([id,label])=>`<label class="checkbox-label"><input type="checkbox" data-layer="${id}" ${layers[id as keyof typeof layers]?'checked':''}>${label}</label>`).join('')}<p>${research?'Contenido externo solo en este entorno local.':'Sin directorio externo cargado para este entorno.'} Identidades no confirmadas se mantienen separadas.</p></div></details><div class="map-tools"><button id="country-frame" title="Regresar al encuadre del país" aria-label="Regresar al encuadre del país">⌖</button><button id="toggle-panel" title="Ampliar o contraer panel" aria-label="Ampliar o contraer panel" aria-expanded="${!panelCollapsed}">☰</button><button id="fullscreen" title="Pantalla completa" aria-label="Pantalla completa">⛶</button><button id="geolocate" title="Compartir mi ubicación (opcional)" aria-label="Compartir mi ubicación (opcional)">◎</button></div><div class="area-controls"><label class="checkbox-label"><input type="checkbox" id="search-area" ${areaOnly?'checked':''}>Buscar solo en esta área</label><label class="checkbox-label"><input type="checkbox" id="distance-sort" ${sortByDistance?'checked':''} ${!userLocation?'disabled':''}>Ordenar por distancia</label></div><details class="tx-legend" open><summary>Leyenda temática</summary><div id="tx-legend" role="group" aria-label="Leyenda interactiva de categorías"></div></details><div id="map-tool-message" class="map-tool-message" role="status" hidden></div>`);
  if(matchMedia('(max-width:760px)').matches)document.querySelector<HTMLDetailsElement>('.tx-legend')!.open=false;
  document.querySelector('.explorer')!.classList.toggle('panel-collapsed',panelCollapsed);
  document.querySelectorAll<HTMLInputElement>('[data-layer]').forEach(el=>el.onchange=()=>{layers[el.dataset.layer as keyof typeof layers]=el.checked;if(['generic','inventory'].includes(el.dataset.layer!)){filters.scope='all';document.querySelector<HTMLSelectElement>('#scope')!.value='all';}updateResults();});
  const message=(text:string)=>{const n=document.querySelector<HTMLElement>('#map-tool-message')!;n.hidden=false;n.textContent=text;};
  document.querySelector<HTMLButtonElement>('#country-frame')!.onclick=()=>{initialBounds=null;map?.setView(activeCountry!.center as [number,number],activeCountry!.zoom,{animate:!reducedMotion()});};
  document.querySelector<HTMLButtonElement>('#toggle-panel')!.onclick=e=>{panelCollapsed=!panelCollapsed;document.querySelector('.explorer')!.classList.toggle('panel-collapsed',panelCollapsed);(e.currentTarget as HTMLElement).setAttribute('aria-expanded',String(!panelCollapsed));setTimeout(()=>map?.invalidateSize(),200);};
  document.querySelector<HTMLButtonElement>('#fullscreen')!.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.querySelector('.explorer')!.requestFullscreen();setTimeout(()=>map?.invalidateSize(),100);}catch{message('Este navegador no habilitó la pantalla completa.');}};
  document.querySelector<HTMLInputElement>('#search-area')!.onchange=e=>{areaOnly=(e.target as HTMLInputElement).checked;updateResults();};
  document.querySelector<HTMLInputElement>('#distance-sort')!.onchange=e=>{sortByDistance=(e.target as HTMLInputElement).checked;updateResults();};
  document.querySelector<HTMLButtonElement>('#geolocate')!.onclick=()=>{if(!navigator.geolocation){message('Geolocalización no disponible.');return;}message('Tu navegador solicitará permiso. La ubicación no se almacena ni se envía al equipo.');navigator.geolocation.getCurrentPosition(position=>{userLocation={latitude:position.coords.latitude,longitude:position.coords.longitude};L.circleMarker([userLocation.latitude,userLocation.longitude],{radius:7,color:'#fff',weight:3,fillColor:'#267dca',fillOpacity:1}).addTo(map!).bindTooltip('Tu ubicación · solo durante esta visita');document.querySelector<HTMLInputElement>('#distance-sort')!.disabled=false;message('Ubicación disponible durante esta visita. Puedes ordenar por distancia.');updateResults();},()=>message('No se obtuvo permiso o no pudo determinarse tu ubicación. Puedes seguir explorando.'),{enableHighAccuracy:false,timeout:12000,maximumAge:60000});};
}

function initMap() {
  const country = activeCountry!;
  map = L.map('map', {zoomControl:false}).setView(country.center as [number,number], country.zoom);
  L.control.zoom({position:'bottomright'}).addTo(map);
  L.control.scale({imperial:false,position:'bottomleft'}).addTo(map);
  L.tileLayer(scopeConfig.tileUrl, {attribution:scopeConfig.tileAttribution, maxZoom:19}).on('tileerror', () => {
    const node = document.querySelector<HTMLElement>('#tile-error'); if (node) node.hidden = false;
  }).addTo(map);
  markers = L.markerClusterGroup({showCoverageOnHover:false,spiderfyOnMaxZoom:true,zoomToBoundsOnClick:true,maxClusterRadius:45,animate:!reducedMotion(),iconCreateFunction:cluster=>L.divIcon({html:`<span>${cluster.getChildCount()}</span>`,className:'science-cluster',iconSize:[44,44]})}).addTo(map);
  map.on('moveend',()=>{if(areaOnly&&!selecting&&!tableView)updateResults();});
  if(initialBounds)map.fitBounds(initialBounds,{animate:false});
}

function setView(table: boolean) {
  tableView = table;
  document.querySelector<HTMLElement>('#map')!.hidden = table;
  document.querySelector<HTMLElement>('#table-container')!.hidden = !table;
  document.querySelector('#map-view')!.classList.toggle('selected', !table);
  document.querySelector('#table-view')!.classList.toggle('selected', table);
  document.querySelector('.explorer')?.classList.toggle('table-mode',table);
  if (!table) requestAnimationFrame(() => map?.invalidateSize());
  updateResults();updateURL();
}

function allRecords():CatalogRecord[] {
  const records:CatalogRecord[]=[...(activeLoad?.dataset?.records||[])];
  const decisions=mergeProposals(research?.proposals||[],activeCountry?.code).filter(isVerified);
  const external=externalCatalog(research);
  for(const r of external){
    const ids=new Set(decisions.filter(p=>p.external_id===r.id&&p.identity_confirmed).map(p=>p.qid));
    if(ids.size===1){const qid=[...ids][0];if(records.some(x=>x.qid===qid))continue;const extra=supplemental.find(x=>x.qid===qid);if(extra){records.push(extra);continue;}}
    records.push(r);
  }
  // Audit records never duplicate an institution already present (one institution, one record, one marker).
  const keys=new Set(records.map(keyOf));
  for(const r of audit)if(!keys.has(keyOf(r))){records.push(r);keys.add(keyOf(r));}
  return records;
}
function classOf(r:CatalogRecord):Classification{
  const key=keyOf(r);let c=classCache.get(key);
  if(!c){c=classify(r,taxonomy,tx,classificationFile);classCache.set(key,c);}
  return c;
}
/** Legend group of a record (one per institution). */
function legendGroup(c:Classification):string{return c.marker==='PL'?'PL':c.marker==='MD'?'MD':c.marker==='PEND'?'PEND':c.primaryBranch!;}
const reviewedScience=(r:CatalogRecord)=>Boolean(r.qid&&classificationFile?.overrides[r.qid]);
function baseFiltered():CatalogRecord[] {
  const verified=new Set(mergeProposals(research?.proposals||[],activeCountry?.code).filter(isVerified).map(p=>p.qid));
  let records=allRecords();
  if(filters.scope==='science')records=records.filter(r=>!r.audit_status);
  if(filters.scope==='expanded')records=records.filter(r=>isScientific(r)||r.audit_status||reviewedScience(r)||!r.qid);
  const kept=new Set(applyLayers(records,layers,verified).map(keyOf));
  if(filters.scope==='expanded')records.forEach(r=>{if(reviewedScience(r))kept.add(keyOf(r));});
  records=records.filter(r=>kept.has(keyOf(r)));
  const scope=filters.scope==='expanded'?'all':filters.scope==='science'&&layers.generic?'all':filters.scope;
  records=filterRecords(records,{...filters,theme:'',scope});
  if(filters.review==='verified')records=records.filter(r=>verified.has(r.qid));
  if(filters.info==='favorites'){const ids=favorites();records=records.filter(r=>ids.has(keyOf(r)));}
  if(map){const b=map.getBounds();records=areaRecords(records,{south:b.getSouth(),west:b.getWest(),north:b.getNorth(),east:b.getEast()},areaOnly,tableView);}
  if(sortByDistance&&userLocation)records.sort((a,b)=>nearest(a)-nearest(b));
  return records;
}
function filtered():CatalogRecord[] {
  const base=baseFiltered();
  lastCounts=taxonomyCounts(base.map(classOf),taxonomy);
  return base.filter(r=>{const c=classOf(r);return matchesTaxonomy(c,txFilter)&&!legendHidden.has(legendGroup(c));});
}
function nearest(r:CatalogRecord):number{return userLocation&&r.coordinates.length?Math.min(...r.coordinates.map(c=>distanceKm(userLocation!,c))):Infinity;}

function renderTaxonomyPanel(){
  const node=document.querySelector<HTMLElement>('#tx-filter-panel');if(!node)return;
  const official=activeLoad?.dataset?.counts.scientific??0;
  node.innerHTML=filterPanelHTML(txFilter,lastCounts,txExpanded,filters.scope==='science',official);
  node.querySelectorAll<HTMLInputElement>('[data-indeterminate]').forEach(el=>{el.indeterminate=true;});
  node.querySelector<HTMLInputElement>('#tx-official')!.onchange=e=>{filters.scope=(e.target as HTMLInputElement).checked?'science':'expanded';const sel=document.querySelector<HTMLSelectElement>('#scope');if(sel)sel.value=filters.scope;updateResults();};
  node.querySelectorAll<HTMLInputElement>('input[name=tx-mode]').forEach(el=>el.onchange=()=>{txFilter.mode=el.value==='and'?'and':'or';updateResults();});
  const toggle=(list:string[],id:string,on:boolean)=>on?(list.includes(id)?list:[...list,id]):list.filter(x=>x!==id);
  node.querySelectorAll<HTMLInputElement>('[data-tx-branch]').forEach(el=>el.onchange=()=>{txFilter.branches=toggle(txFilter.branches,el.dataset.txBranch!,el.checked);updateResults();});
  node.querySelectorAll<HTMLInputElement>('[data-tx-discipline]').forEach(el=>el.onchange=()=>{txFilter.disciplines=toggle(txFilter.disciplines,el.dataset.txDiscipline!,el.checked);updateResults();});
  node.querySelectorAll<HTMLInputElement>('[data-tx-flag]').forEach(el=>el.onchange=()=>{const k=el.dataset.txFlag as 'planetarium'|'multidisciplinary'|'pending';txFilter[k]=el.checked;updateResults();});
  node.querySelectorAll<HTMLButtonElement>('[data-tx-expand]').forEach(b=>b.onclick=()=>{const id=b.dataset.txExpand!;if(txExpanded.has(id))txExpanded.delete(id);else txExpanded.add(id);const open=txExpanded.has(id);b.setAttribute('aria-expanded',String(open));b.setAttribute('aria-label',`${open?'Contraer':'Expandir'} ${lookup(id).name}`);node.querySelector<HTMLElement>(`#tx-sub-${id}`)!.hidden=!open;});
  node.querySelector<HTMLButtonElement>('#tx-clear')!.onclick=()=>{txFilter=emptyTaxonomyFilter();legendHidden=new Set();updateResults();};
}
/** Refresh panel state without rebuilding it, so keyboard focus is preserved. */
function syncTaxonomyPanel(){
  const node=document.querySelector<HTMLElement>('#tx-filter-panel');if(!node)return;
  if(!node.firstElementChild){renderTaxonomyPanel();return;}
  node.querySelectorAll<HTMLElement>('.tx-tree .tx-count').forEach(el=>{
    const input=el.parentElement?.querySelector<HTMLInputElement>('input');
    const id=input?.dataset.txBranch||input?.dataset.txDiscipline||({planetarium:'PL',multidisciplinary:'MD',pending:'PEND'} as Record<string,string>)[input?.dataset.txFlag||''];
    if(id){const n=lastCounts[id]??0;el.textContent=String(n);el.setAttribute('aria-label',`${n} ${n===1?'institución':'instituciones'}`);}
  });
  node.querySelectorAll<HTMLInputElement>('[data-tx-branch]').forEach(el=>{const id=el.dataset.txBranch!;el.checked=txFilter.branches.includes(id);el.indeterminate=!el.checked&&txFilter.disciplines.some(d=>d.startsWith(id));});
  node.querySelectorAll<HTMLInputElement>('[data-tx-discipline]').forEach(el=>{el.checked=txFilter.disciplines.includes(el.dataset.txDiscipline!);});
  node.querySelectorAll<HTMLInputElement>('[data-tx-flag]').forEach(el=>{el.checked=txFilter[el.dataset.txFlag as 'planetarium'|'multidisciplinary'|'pending'];});
  node.querySelectorAll<HTMLInputElement>('input[name=tx-mode]').forEach(el=>{el.checked=el.value===txFilter.mode;});
  node.querySelector<HTMLInputElement>('#tx-official')!.checked=filters.scope==='science';
}
function renderLegendAndStats(records:CatalogRecord[]){
  const legend=document.querySelector<HTMLElement>('#tx-legend');
  if(legend){
    const shown=taxonomyCounts(records.map(classOf),taxonomy);
    const groups:Record<string,number>={};for(const r of records){const g=legendGroup(classOf(r));groups[g]=(groups[g]||0)+1;}
    const base=baseFiltered().filter(r=>matchesTaxonomy(classOf(r),txFilter));const all:Record<string,number>={};for(const r of base){const g=legendGroup(classOf(r));all[g]=(all[g]||0)+1;}
    void shown;
    legend.innerHTML=legendHTML(all,legendHidden);
    legend.querySelectorAll<HTMLButtonElement>('[data-legend-toggle]').forEach(b=>b.onclick=()=>{const id=b.dataset.legendToggle!;if(legendHidden.has(id))legendHidden.delete(id);else legendHidden.add(id);updateResults();document.querySelector<HTMLButtonElement>(`[data-legend-toggle="${id}"]`)?.focus();});
  }
  const stats=document.querySelector<HTMLElement>('#tx-stats');
  if(stats)stats.innerHTML=statsHTML(taxonomyCounts(records.map(classOf),taxonomy),records.length,records.filter(isScientific).length,records.filter(r=>r.audit_status).length);
}

function updateResults(fit = false) {
  const records = filtered();
  const data = activeLoad?.dataset;
  const count = document.querySelector('#result-count')!;
  const unique=new Set(records.map(keyOf)).size;
  count.textContent = data ? `${unique} ${unique === 1 ? 'institución' : 'instituciones'}${records.some(r=>!r.qid)?` · ${records.filter(r=>r.qid).length} con QID`:''}${hasTaxonomyFilter(txFilter)||legendHidden.size?' · filtro temático activo':''}` : 'Datos no disponibles';
  document.querySelector('#results-list')!.innerHTML = records.length ? records.map(r => {const c=classOf(r);const a=auditLabel(c,c.provenance.proposed.length>0);return `<button class="institution-card ${selected === keyOf(r) ? 'active' : ''}" data-qid="${esc(keyOf(r))}"><span class="institution-icon tx-card-icon" style="--tx:${markerColor(c)}">${lucide(markerIcon(c),18)}</span><span class="institution-card-content"><strong>${esc(nameOf(r))}</strong>${chipsCompact(c)}<span class="institution-type">${esc(r.types.map(t => t.label).join(' · ') || ('external_theme' in r ? r.external_theme : 'Sin clasificación en Wikidata'))}</span><span class="institution-location">${esc(r.territories.map(t => t.label).join(' · ') || ('external_city'in r?[r.external_city,r.external_province].filter(Boolean).join(' · '):'Entidad territorial no indicada'))}</span><span class="record-row"><span class="tx-audit-tag ${a.cls}">${esc(a.text)}</span><span class="record-status ${r.coordinates.length ? 'located' : 'missing'}">${r.coordinates.length ? 'Con ubicación' : 'Sin coordenadas · visible en tabla'}</span></span></span></button>`;}).join('') : `<div class="empty-state">${icon('search')}<h2>${data ? 'Sin resultados para estos filtros' : 'Aún no hay una captura disponible'}</h2><p>${data ? 'Prueba con otro nombre, cambia OR/AND o amplía el alcance. Los registros sin coordenadas permanecen en el listado.' : 'Consulta el aviso de extracción. Esto no significa que no existan instituciones.'}</p></div>`;
  document.querySelector('#table-container')!.innerHTML = `<div class="table-intro"><h2>El inventario, sin puntos ciegos</h2><p>Esta tabla conserva también las instituciones sin coordenadas. La clasificación de Mapa Vivo se muestra separada de la clase original de Wikidata.</p></div><table><caption class="sr-only">Instituciones filtradas de ${esc(activeCountry!.name)}</caption><thead><tr><th scope="col">Institución</th><th scope="col">Mapa Vivo</th><th scope="col">Clase en Wikidata</th><th scope="col">Ubicación</th><th scope="col">Coordenadas</th><th scope="col">Wikidata</th></tr></thead><tbody>${records.map(r => {const c=classOf(r);const a=auditLabel(c,c.provenance.proposed.length>0);return `<tr><td><button class="table-name" data-qid="${esc(keyOf(r))}">${esc(nameOf(r))}</button><span class="table-subtitle"><span class="tx-audit-tag ${a.cls}">${esc(a.text)}</span></span></td><td>${chipsCompact(c)}</td><td>${esc(r.types.map(t => t.label).join('; ')||('external_theme'in r?'Fuente externa: '+r.external_theme:'Sin P31'))}</td><td>${esc(r.territories.map(t => t.label).join('; ') || ('external_city'in r?[r.external_city,r.external_province].filter(Boolean).join('; '):'') || 'No indicada')}</td><td>${r.coordinates.length ? `${r.coordinates[0].latitude.toFixed(5)}, ${r.coordinates[0].longitude.toFixed(5)}${r.coordinates.length>1?`<br><small>+${r.coordinates.length-1} valor(es) adicional(es) en Wikidata</small>`:''}` : '<span class="record-status missing">Sin coordenadas</span>'}</td><td>${r.qid?`<a href="https://www.wikidata.org/wiki/${r.qid}" target="_blank" rel="noopener noreferrer">${r.qid}</a>`:'Sin QID'}</td></tr>`;}).join('')}</tbody></table>${!records.length ? '<p class="table-empty">No hay filas disponibles para la selección actual.</p>' : ''}`;
  document.querySelectorAll<HTMLButtonElement>('[data-qid]').forEach(b => b.onclick = () => openDetail(b.dataset.qid!));
  markers?.clearLayers();markerIndex.clear();
  const points: L.LatLngExpression[] = [];
  for (const record of records) {
    const key=keyOf(record);
    if(!record.coordinates.length||markerIndex.has(key))continue; // one institution, one marker
    const coord=record.coordinates[0];
    const point: L.LatLngExpression = [coord.latitude, coord.longitude]; points.push(point);
    const c=classOf(record);const m=markerHTML(c,selected===key);
    const marker = L.marker(point, {title:nameOf(record), alt:nameOf(record), keyboard:true, icon:L.divIcon({className:m.className, html:m.html, iconSize:[36,42],iconAnchor:[18,40]})})
      .on('click', () => openDetail(key)).bindTooltip(`${esc(nameOf(record))}<br><small>${esc(tooltipClass(c))}</small>`,{direction:'top',offset:[0,-35]}).addTo(markers!);
    markerIndex.set(key,[marker]);
    marker.on('add',()=>bindMarkerKey(marker,record));
    bindMarkerKey(marker,record);
  }
  if (fit && points.length>1 && !tableView && !initialBounds) map?.fitBounds(L.latLngBounds(points), {padding:[45,45],maxZoom:11});
  const withCoords = records.filter(r => r.coordinates.length).length;
  const officialTotal=data?.counts.scientific??0;
  document.querySelector('#map-summary')!.innerHTML = `${icon('pin')}<span>${data ? `<strong>${withCoords}</strong> con ubicación <span class="summary-divider">/</span> <strong>${records.length - withCoords}</strong> sin coordenadas` : 'Sin captura válida'}<small>${markerIndex.size} marcadores únicos · alcance oficial del reto: ${officialTotal} (conteo no alterado) · ${records.filter(r=>r.audit_status).length} posibles omisiones o propuestas en la vista. ${areaOnly&&!tableView?'Área visible activa; la tabla general conserva los registros sin ubicación.':''}</small></span>`;
  syncTaxonomyPanel();renderLegendAndStats(records);
  if (selected && !allRecords().some(r => keyOf(r) === selected)) { selected = null; document.querySelector<HTMLElement>('#detail')!.hidden = true; }
  updateURL();
}
function markerColor(c:Classification):string{return c.marker==='PL'?lookup('PL').color:c.marker==='MD'?lookup('MD').color:c.marker==='PEND'?lookup('PEND').color:lookup(c.primaryBranch!).color;}
function markerIcon(c:Classification):string{return c.marker==='PL'?lookup('PL').icon:c.marker==='MD'?lookup('MD').icon:c.marker==='PEND'?lookup('PEND').icon:lookup(c.primaryDiscipline||c.primaryBranch!).icon;}
function tooltipClass(c:Classification):string{return c.marker==='PL'?'PL · Planetario':c.primaryDiscipline?`${c.primaryDiscipline} · ${lookup(c.primaryDiscipline).name}`:c.primaryBranch?`${c.primaryBranch} · ${lookup(c.primaryBranch).name}`:c.marker==='MD'?'MD · Multidisciplinario':'Clasificación pendiente';}

function openDetail(qid: string, focus = true) {
  const r = allRecords().find(x => keyOf(x) === qid);
  if (!r) return;
  if (focus) detailTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  selected=qid;
  const node=document.querySelector<HTMLElement>('#detail')!;node.hidden=false;
  const saved=favorites();
  node.innerHTML=detailHTML(r,(!r.qid&&research&&!r.audit_status?research.generated_at:r.audit_status&&classificationFile?classificationFile.generated_at:activeLoad!.dataset!.generated_at),mergeProposals(research?.proposals||[],activeCountry?.code),saved.has(qid),detailBlockHTML(classOf(r),r.audit_note));
  document.querySelector<HTMLButtonElement>('#favorite-detail')!.onclick=()=>{try{if(saved.has(qid))saved.delete(qid);else saved.add(qid);localStorage.setItem('mapa-vivo-favorites',JSON.stringify([...saved]));openDetail(qid,false);}catch{document.querySelector('#detail-message')!.textContent='No se pudo guardar el favorito en este navegador.';}};
  document.querySelector<HTMLButtonElement>('#share-detail')!.onclick=async()=>{try{await navigator.clipboard.writeText(location.href);document.querySelector('#detail-message')!.textContent='Enlace copiado con institución y filtros.';}catch{document.querySelector('#detail-message')!.textContent=location.href;}};
  document.querySelector<HTMLButtonElement>('#correct-detail')!.onclick=()=>{contributionTarget=r.qid;contributionName=nameOf(r);section='community';renderShell();};
  document.querySelector<HTMLButtonElement>('#locate-detail')?.addEventListener('click',()=>{setView(false);revealMarker(qid);});
  if(r.images.length){void commonsPhoto(r.images[0]).then(photo=>{if(!photo||selected!==qid||!node.isConnected)return;const element=document.querySelector('#detail-photo')!;element.classList.add('has-photo');element.innerHTML=`<img src="${esc(photo.url)}" alt="Fotografía de ${esc(nameOf(r))}" loading="lazy"><p class="photo-attribution">${esc(photo.author)} · <a href="${esc(photo.licenseUrl)}" target="_blank" rel="noopener noreferrer">${esc(photo.license)}</a> · <a href="${esc(photo.page)}" target="_blank" rel="noopener noreferrer">Commons</a></p>`;});}
  document.querySelector<HTMLButtonElement>('#close-detail')!.onclick = closeDetail;
  if (r.coordinates.length && !tableView && focus) revealMarker(qid);
  markerIndex.forEach((group,key)=>group.forEach(m=>{m.getElement()?.classList.toggle('selected-marker',key===qid);m.setZIndexOffset(key===qid?1000:0);}));
  document.querySelector<HTMLButtonElement>(`.institution-card[data-qid="${CSS.escape(qid)}"]`)?.scrollIntoView({block:'nearest',behavior:reducedMotion()?'instant':'smooth'});
  document.querySelectorAll<HTMLElement>('.institution-card').forEach(b => b.classList.toggle('active', b.dataset.qid === qid));
  if (focus) document.querySelector<HTMLElement>('#detail-title')!.focus();
  updateURL();
}
function closeDetail() {
  selected = null;
  document.querySelector<HTMLElement>('#detail')!.hidden = true;
  document.querySelectorAll('.institution-card.active').forEach(n => n.classList.remove('active'));
  if (detailTrigger?.isConnected && detailTrigger.offsetParent !== null) detailTrigger.focus();
  else document.querySelector<HTMLInputElement>('#search')?.focus();
  detailTrigger = null; updateURL();
}
document.addEventListener('keydown', e => {if(e.key === 'Escape' && selected && section === 'explore') closeDetail();});

function exportCSV() {
  const rows: unknown[][] = [['ID registro','QID','Nombre es','Nombre en','Descripción es','Descripción en','Tipos QID','Tipos','País','Territorio','Dirección','Coordenadas lat,lon','Alcance científico','Fecha de captura','Temáticas educativas','Fuente','Estado','Mapa Vivo: rama principal','Mapa Vivo: disciplina principal','Mapa Vivo: disciplinas secundarias','Mapa Vivo: ramas','Tipo institucional','Multidisciplinario','Estado de auditoría','Propuesta Wikidata']];
  filtered().forEach(r => rows.push([keyOf(r),r.qid,r.labels.es,r.labels.en,r.descriptions.es,r.descriptions.en,r.types.map(t=>t.qid).join('; '),r.types.map(t=>t.label).join('; '),r.countries.map(c=>c.label).join('; '),r.territories.map(t=>t.label).join('; '),r.addresses.map(a=>a.text).join('; '),r.coordinates.map(c=>`${c.latitude},${c.longitude}`).join('; '),isScientific(r)?'sí':'por investigar',activeLoad!.dataset!.generated_at,themesOf(r).map(t=>themeLabels[t]).join('; '),r.qid?'Wikidata':r.audit_status?'Fuente externa (auditoría)':'Selección externa local',r.review_status,...(c=>[c.primaryBranch||'',c.primaryDiscipline||'',c.secondaryDisciplines.join('; '),c.branches.join('; '),c.institutionType==='PL'?'PL':c.institutionType,c.multidisciplinary?'MD':'',auditLabel(c,c.provenance.proposed.length>0).text,c.provenance.proposed.map(p=>p.id+': '+p.proposed).join(' | ')])(classOf(r))]));
  const url = URL.createObjectURL(new Blob(['\uFEFF'+rows.map(row=>row.map(csvValue).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const a = document.createElement('a'); a.href=url; a.download=`mapa-vivo-${activeCountry!.code}.csv`; a.click(); setTimeout(()=>URL.revokeObjectURL(url),5000);
}

function renderSection(){
  const target=document.querySelector('#main')!;
  target.innerHTML='<section class="content-page research-page"></section>';
  mountResearch(target.querySelector<HTMLElement>('section')!,{section,countryCode:activeCountry!.code,countryName:activeCountry!.name,workspace:research,dataset:activeLoad?.dataset||null,wikiRecords:[...(activeLoad?.dataset?.records||[]),...supplemental],openInstitution:id=>{selected=id;section='explore';renderShell();},filterMissing:value=>{filters={search:'',scope:'all',type:'',info:value};layers.inventory=true;selected=null;section='explore';renderShell();},contributionInstitution:contributionTarget,contributionName,validation});
}

async function boot() {
  (window as Window & {L:typeof L}).L=L;
  await import('leaflet.markercluster');
  const p = new URLSearchParams(location.search);
  section = sections.some(s => s[0] === p.get('section')) ? p.get('section')! : 'explore';
  tableView = p.get('view') === 'table'; selected = p.get('institution')||p.get('qid');
  filters = {search:p.get('search') || '', scope:['science','expanded','all','research','external'].includes(p.get('scope') || '') ? p.get('scope')! : 'science',type:p.get('type') || '',info:p.get('info') || '',theme:p.get('theme')||'',source:p.get('source')||'',review:p.get('review')||''};
  if(p.has('layers')){const enabled=new Set(p.get('layers')!.split(','));for(const key of Object.keys(layers) as (keyof typeof layers)[])layers[key]=enabled.has(key);}
  areaOnly=p.get('area')==='1';
  txFilter=parseTaxonomyFilter(p.get('tx'),p.get('txm'),taxonomy);legendHidden=new Set((p.get('lh')||'').split(',').filter(Boolean));
  const bounds=p.get('bbox')?.split(',').map(Number);if(bounds?.length===4&&bounds.every(Number.isFinite)&&Math.abs(bounds[0])<=90&&Math.abs(bounds[2])<=90&&Math.abs(bounds[1])<=180&&Math.abs(bounds[3])<=180)initialBounds=[[bounds[0],bounds[1]],[bounds[2],bounds[3]]];
  const code = p.get('country');
  if (code) void openCountry(code); else home();
  void loadResearch('ec').then(w=>{homeWorkspace=w;const node=document.querySelector('[data-country=ec] .country-facts');if(node&&w)node.textContent='Directorio y RMI: 175 + 148 registros · selección operativa: 12 · verificación pendiente';});
  await Promise.all(countries.map(async c => {
    allLoads[c.code] = await loadCountry(c);
    const n = document.querySelector(`#stats-${c.code}`); if (n) n.textContent = statusLabel(allLoads[c.code]);
  }));
}
void boot();
