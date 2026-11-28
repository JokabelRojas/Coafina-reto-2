# Informe de la segunda etapa — Mapa Vivo

27 de noviembre de 2026, hora de Quito. Desarrollo sobre la versión existente.

## Restauración y cambios

Checkpoint original: `43d12d1`; checkpoint completo con consultas originales y
atributos de conservación de bytes: `cb402c9`. No se sobrescribieron los archivos
de Descargas. No se configuró un remoto ni se publicaron fuentes externas.

Archivos principales nuevos: `pipeline/importers.py`, `matching.py`, `research.py`,
`discover.py`, `export_research.py`, `validate_deliverables.py`; mapeo en
`config/imports/ecuador.json`; contratos en `src/domain/research.ts`,
`external-catalog.ts` y schemas; repositorios `research.ts`, `commons.ts`; vistas
`src/ui/research-panel.ts`, `institution-detail.ts`; estilos `src/research.css`;
pruebas `tests/research.test.ts`, `test_research.py`.

Se extendieron `src/main.ts`, `domain/catalog.ts`, `domain/types.ts`,
`repositories/wikidata.ts`, `vite.config.ts`, README y configuración npm.
Se conservaron los JSON originales de los tres países, consultas y capturas previas.
Dependencias nuevas justificadas: Leaflet.markercluster 1.5.3 y sus tipos para
Leaflet 1.9.4. No se introdujo otro framework, backend o servicio de pago.

## Funcionalidades

Importación Excel/CSV/JSON configurable; trazabilidad; comparación con señales;
búsqueda de candidatos fuera del inventario; diferencias visibles; auditoría
interactiva y navegación a registros. Propuestas exportables JSON/CSV, edición
local del valor sugerido y revisión con historial. Formulario ciudadano local con
fotografía opcional y declaración de licencia, sin envío remoto.

Clustering, desagrupación y spiderfy para superposiciones; iconos temáticos;
leyenda y filtros educativos; capas de procedencia; selección sincronizada;
flyTo respetando movimiento reducido; encuadre del país; pantalla completa;
panel contraíble; escala; sugerencias por nombre/alias/ciudad/QID; filtros de
fuente y revisión; búsqueda por área; favoritos locales; geolocalización opcional
y orden por distancia; enlaces de ficha con filtros; indicaciones externas.

Las fichas mantienen fuentes, fechas, datos ausentes, acciones y propuestas
separadas. Commons tiene un cargador restrictivo de licencias individuales y
gráfico propio de respaldo; no se garantiza fotografía para cada institución.

## Datos y candidatos

175 filas del directorio, 148 del RMI, 175 del cruce y 12 de selección: 510 filas
con originales preservados. Solo 323 son filas de directorios; no se consideran
323 entidades únicas confirmadas. Selección de 12 no exhaustiva ni certificada.

159 alternativas para 113 registros; 222 sin candidato; 85 casos automáticos
dudosos; 10 borradores de mejora sobre tres QID. Cero propuestas verificadas.
Ecuador mantiene 46 instituciones en la captura Wikidata, 2 científicas;
Venezuela 61/7 y Perú 193/14. Los datos de búsqueda suplementaria no alteran esos
conteos ni se dibujan como instituciones ecuatorianas confirmadas.

Archivos para la investigadora en `output/research/`: `candidates.json`,
`candidates.csv`, `uncertain-cases.json`, `import-reports.json`,
`heritage-note-draft.txt`, `user-test-template.csv`, `team-contributions-template.csv`.
Todos son locales, excluidos de Git.

## Pruebas

Antes: 12 pruebas originales y build aprobados. Después: 21 pruebas TypeScript
y 16 Python aprobadas; build Vite/TypeScript correcto. Verificación de hashes,
importación real y sintética, nulos, duplicados, señales y contradicciones,
verificaciones rechazadas, historial, CSV con comillas/saltos de línea,
contadores, capas, filtros combinados, área y conservación de filas sin ubicación.

Las seis consultas reales de mapa/tabla WDQS se volvieron a ejecutar y validar.
Sus respuestas y fechas están en `data/raw/deliverable-validation/`; estado
publicable en `public/data/deliverables-validation.json`.

En navegador: clustering de Venezuela, apertura de marcador por Enter y cierre
por Escape, cambio de países, filtro de astronomía en Perú (dos planetarios),
tabla móvil a 390 × 844 con tres instituciones venezolanas sin coordenadas,
conservación de esas filas al activar búsqueda por área, comparación real de
Gustavo Orcés, rechazo de una verificación incompleta y generación de contribución
claramente marcada como demostración. No se guardó una verificación ficticia.

Las esperas del navegador integrado para descarga y selector de archivos se
bloquearon; se recuperó la sesión. La importación por archivo tiene esa limitación
de validación automática. La alternativa de pegar CSV se probó en la interfaz con
los 10 candidatos reales: importación correcta y cero propuestas verificadas.
Los archivos efectivos se generaron
y comprobaron con el pipeline; la entrega de descargas del navegador integrado
puede depender del entorno. No confundir un clic de descarga con recepción remota.

Capturas locales en `output/screenshots/`, incluyendo `mapa-movil.jpg` y
`auditoria-local.jpg`. El navegador mostró problemas de escala al capturar con
viewport de escritorio forzado; las capturas de viewport restaurado son las de
referencia. No representan una prueba exhaustiva de todos los navegadores.

## Criterios oficiales

| Criterio | Estado real |
|---|---|
| Vista abierta | Mapas/tablas públicos de WDQS ejecutados y validados; app local funcional. |
| Utilidad | Exploración temática, fichas, fuentes y tabla implementadas; validación con personas pendiente. |
| Propuestas | 10 candidatos, 0 verificados. Falta revisión y corroboración del equipo. |
| Licencias y reproducción | Capturas, hashes, fechas y consultas conservadas; originales externos restringidos y no publicados. |
| Trabajo conjunto | Bases aportadas por el equipo y QA técnica realizadas; prueba educativa e identificación de contribuciones individuales pendientes. |

La nota existe como borrador exportable, no como hallazgos finales aprobados.
Los casos dudosos son automáticos hasta que una persona registre su revisión.
No se ha editado Wikidata ni enviado una nota al WikiProject.

## Ejecución

```powershell
cd 'C:\Users\Ariel Ramos\Desktop\Coafina reto 2'
npm.cmd run dev
```

Abrir http://127.0.0.1:5173/. Las dependencias ya están instaladas. Desde otro
equipo: `npm.cmd ci`, crear `.venv`, instalar `requirements-lock.txt` y ejecutar
la importación con sus archivos originales. `build`/`preview` excluyen los datos
externos restringidos; para investigación usar `dev`.

## Limitaciones y siguiente paso

No hay autenticación, colaboración remota ni Supabase. Las decisiones solo
persisten en el navegador y deben exportarse. La geolocalización no se activó en
QA para no compartir una ubicación real; el permiso debe otorgarlo el usuario.
Pantalla completa y descargas dependen del navegador. No se ejecutó una edición
manual de Wikimedia, prueba con personas ni aprobación humana.

Prioridad siguiente: que la investigadora revise las correspondencias y evidencia
de los 10 borradores, complete/ajuste valores y QID, documente decisiones y
seleccione 5–10 mejoras sustentadas. Ejecutar las seis tareas del protocolo con
personas y registrar resultados reales. Resolver permisos de redistribución antes
de publicar contenidos externos. Supabase se reserva para una etapa posterior.
