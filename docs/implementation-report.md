# Primer bloque implementado — fases 1, 2 y 3

Fecha: 27 de noviembre de 2026. Aplicación local, sin publicación ni cambios
remotos en Wikimedia.

## 1. Archivos creados y modificados

La carpeta no tenía código previo. Se crearon:

- Configuración web: `package.json`, `package-lock.json`, `tsconfig.json`,
  `vite.config.ts`, `index.html` y `.gitignore`.
- Configuración Python: `pyproject.toml` y `requirements-lock.txt`.
- `config/countries.json` y `config/scope.json`.
- Contratos JSON Schema en `schemas/` y TypeScript en `src/domain/types.ts`.
- Interfaz en `src/main.ts` y `src/styles.css`; lógica independiente de catálogo
  en `src/domain/catalog.ts`; acceso a capturas en `src/repositories/wikidata.ts`.
- Extracción, normalización, inspección y verificación en `pipeline/`.
- Cinco plantillas SPARQL en `queries/`, capturas originales por ejecución en
  `data/raw/`, versiones normalizadas en `data/normalized/` y manifiestos.
- JSON, GeoJSON y estado por país en `public/data/`.
- Consultas ejecutables, enlaces WDQS y conteos CSV en `deliverables/ec`,
  `deliverables/ve` y `deliverables/pe`.
- Pruebas en `tests/`; instrucciones en `README.md`; contratos, fuentes,
  metodología y QA en `docs/`.

Se inicializó Git, sin remoto ni push. Los originales de Ecuador se copiaron
con hashes idénticos a `data/external/`, excluidos de Git y de `public/`.
No se modificaron los archivos de Descargas.

## 2. Dependencias instaladas

Web: Leaflet 1.9.4; TypeScript 5.9.3; Vite 6.4.6; tipos Leaflet 1.9.23.
`npm install` informó cero vulnerabilidades en su comprobación inicial.
Python: Pandas 2.3.3, openpyxl 3.1.5, RapidFuzz 3.14.6 y dependencias
transitivas registradas en `requirements-lock.txt`, dentro de `.venv/`.
Pandas y RapidFuzz quedan preparados para la siguiente fase, sin simular que
ya exista comparación externa.

## 3. Consultas ejecutadas

En cada país se ejecutaron `scientific-table`, `museum-inventory`,
`generic-museums`, `counts-by-type` y `classifications`: 15 ejecuciones SPARQL
correctas en las tres capturas finales, además de los intentos anteriores.
La variante Map comparte el cuerpo de la consulta Table y cambia la directiva
de visualización. Se recuperaron además declaraciones mediante wbgetentities.

La consulta inicial de conteo excedió el tiempo del servicio. Se sustituyó por
un conteo sobre la cohorte explícita de QID obtenidos por descubrimiento.
Las etiquetas se resuelven después de agregar. Las plantillas originales,
consultas renderizadas, respuestas y fechas permiten auditar el resultado.

## 4. Resultados reales de las capturas finales

| País | Inventario | Alcance científico | Científicos con coordenadas | Científicos sin coordenadas | Inventario sin coordenadas | Genéricos fuera del alcance |
|---|---:|---:|---:|---:|---:|---:|
| Ecuador | 46 | 2 | 1 | 1 | 12 | 39 |
| Venezuela | 61 | 7 | 4 | 3 | 27 | 36 |
| Perú | 193 | 14 | 11 | 3 | 32 | 148 |

Horas de finalización de capturas en Quito: Ecuador 16:36, Venezuela 16:36 y
Perú 16:39. Las fechas UTC exactas están en cada JSON y manifiesto.
Estos son resultados de criterios de consulta, no censos exhaustivos de los países.
Un candidato genérico todavía no es una institución científica omitida verificada.

Excel: hoja principal `Museos Ecuador`, 175 filas de datos y 29 columnas observadas;
hoja adicional `Control y notas`. No se validó su contenido contra las páginas PDF.

## 5. Funcionalidades

Selección de tres países configurables; mapa Leaflet/OSM; marcadores; zoom;
listado; búsqueda por nombre, aliases y QID; filtros de alcance, clasificación y
disponibilidad; fichas; enlaces Wikidata; fechas; tabla con registros sin
coordenadas; exportación CSV; descarga JSON/GeoJSON; diagnóstico de completitud;
conteos y enlaces de mapa/tabla WDQS. Navegación y estados pendientes explícitos.

## 6. Pruebas

12 pruebas automatizadas correctas; compilación TypeScript/Vite correcta;
integridad de capturas y geometrías reconciliada. HTTP local 200.
Comprobación visual en escritorio y móvil. Ver `docs/qa.md` para alcance.

## 7. Limitaciones y errores

Se resolvieron los bloqueos de red del entorno mediante permisos de ejecución,
el servidor local y la consulta de conteos. Hubo un 502 transitorio de Perú,
recuperado con reintento. Un intento de conteo utilizó una plantilla en transición
y dio 400; la ejecución final usa parámetros sustituidos y pasó las pruebas.

Pendientes: importación reutilizable Excel/CSV/JSON, comparación externa,
identidad confirmada, discrepancias revisadas, 5–10 propuestas verificadas,
casos dudosos revisados y nota final para el WikiProject. Participación y revisión
experta no tienen backend, autenticación ni almacenamiento; no simulan envíos.

La tabla no demuestra funcionamiento actual de una institución. La jerarquía
de Wikidata puede incluir tipos cuya pertinencia científica requiera discusión.
La interfaz no aplica automáticamente la semántica temporal de calificadores.
Las teselas y Google Fonts dependen de red; la tabla usa capturas locales.
La licencia de redistribución de los originales no se ha comprobado.

## 8. Comandos

En esta carpeta ya preparada:

```powershell
npm.cmd run dev
```

Abrir http://127.0.0.1:5173/. Para actualizar datos:

```powershell
.\.venv\Scripts\python.exe -m pipeline.extract --refresh
```

Para validar:

```powershell
npm.cmd test
.\.venv\Scripts\python.exe -m unittest discover -s tests -p 'test_*.py' -v
npm.cmd run build
```

La instalación desde cero y preview están documentados en `README.md`.

## 9. Siguiente fase

Crear el adaptador configurable del Excel ecuatoriano preservando sus 29 campos,
categorías originales y página/fila. Revisar una muestra contra el PDF, generar
candidatos de identidad con señales múltiples y comenzar la investigación humana
de propuestas sin etiquetar como verificada ninguna sugerencia automática.
