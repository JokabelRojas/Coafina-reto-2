# Mapa Vivo

Explorador local de museos científicos, sus subclases y planetarios de Ecuador,
Venezuela y Perú. Prototipo del Reto 02 de CoAfina, con espacio local de investigación,
comparación y revisión de propuestas. Ver `docs/stage-2-report.md`.

## Inicio rápido (Windows / PowerShell)

Requisitos: Node 22.17 o superior compatible con Vite 6; Python 3.11 o superior
(probado con 3.13.5). No se necesitan claves privadas ni servicios de pago.

Desde la carpeta del proyecto:

```powershell
npm.cmd ci
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-lock.txt
.\.venv\Scripts\python.exe -m pip install --no-deps -e .
npm.cmd run dev
```

Abrir http://127.0.0.1:5173/. Las capturas reales están incluidas: el navegador
no consulta SPARQL por cada visita. La cartografía OSM y las fuentes tipográficas
requieren conexión; la interfaz tiene tipografías de respaldo. No se precargan
teselas. Si falla el mapa base, el catálogo y la tabla siguen siendo utilizables.

La instalación editable es opcional para ejecutar `python -m pipeline.extract`
desde esta carpeta. Alternativa de instalación flexible: `pip install -e .`;
para reproducir las versiones comprobadas, usar `requirements-lock.txt`.

## Datos reales y actualización explícita

```powershell
# Reutilizar las capturas publicadas sin peticiones remotas
.\.venv\Scripts\python.exe -m pipeline.extract
# Obtener nuevas capturas de los tres países
.\.venv\Scripts\python.exe -m pipeline.extract --refresh
# Actualizar un país
.\.venv\Scripts\python.exe -m pipeline.extract --country ec --refresh
# Comprobar clases, países y propiedades con la API oficial
.\.venv\Scripts\python.exe -m pipeline.verify_identifiers
```

Cada ejecución guarda consultas exactas, respuestas originales, fechas UTC y
hashes SHA-256 en `data/raw/wikidata/<país>/<ejecución>/`. Los resultados
normalizados tienen versiones en `data/normalized/` y se sirven desde
`public/data/`. Un error conserva la última captura válida y genera un estado
de error separado. Sin captura válida se muestra indisponibilidad, nunca un
conteo de cero inferido del fallo. Una captura existente solo se reutiliza;
para comprobar su integridad ejecutar las pruebas.

Los valores de países se configuran en `config/countries.json`; las clases y
el proveedor cartográfico en `config/scope.json`. Tras añadir un país se debe
ejecutar la extracción. La cobertura depende del modelado en Wikidata.

## Investigación original (sin publicación)

```powershell
.\.venv\Scripts\python.exe -m pipeline.inspect_sources --directory 'C:/Users/Ariel Ramos/Downloads' --copy
```

La inspección es de solo lectura. `--copy` copia los dos originales a
`data/external/` y comprueba sus hashes; rehúsa sobrescribir un archivo distinto.
Los originales se excluyen de Git y de la web. El informe de estructura está en
`data/manifests/external-inspection.json`. Todavía no se ha validado el contenido
completo contra el PDF. La importación normalizada está implementada en esta etapa.

## Investigación y propuestas (segunda etapa)

```powershell
# Importar los cuatro Excel reales mediante el mapeo configurado
.\.venv\Scripts\python.exe -m pipeline.research --directory 'C:/Users/Ariel Ramos/Downloads'
# Búsqueda acotada fuera del inventario inicial (requiere red, no confirma identidades)
.\.venv\Scripts\python.exe -m pipeline.discover
# Recalcular candidatos con los elementos descubiertos
.\.venv\Scripts\python.exe -m pipeline.research --directory 'C:/Users/Ariel Ramos/Downloads'
# Preparar archivos para trabajar sin programar
.\.venv\Scripts\python.exe -m pipeline.export_research
# Volver a ejecutar y validar los enlaces compartibles
.\.venv\Scripts\python.exe -m pipeline.validate_deliverables
npm.cmd run dev
```

El mapeo está en `config/imports/ecuador.json`. `pipeline.importers` admite XLSX,
CSV y JSON. Los originales íntegros, normalizados, informes y candidatos quedan
en `data/research/`, excluido de Git y de `dist/`. El servidor local de Vite sirve
solo una proyección con campos permitidos en `/research/ec.json`; no incluye
los campos originales de contacto del RMI. Los directorios completos no se publican.

**Para usar la investigación y revisión con los datos externos, ejecutar `dev`.**
`build` y `preview` conservan el explorador público de Wikidata, pero excluyen
los contenidos externos cuya licencia sigue pendiente. No hay backend ni auth.
El endpoint local no debe exponerse a una red pública.

`output/research/` contiene candidatos JSON/CSV, casos dudosos, informes, nota
borrador y plantillas de prueba educativa y contribuciones. Son archivos locales,
excluidos de Git. Las propuestas se pueden importar y exportar desde la aplicación.
Las decisiones se guardan en localStorage, por país, y requieren exportación para
compartirlas. Si el selector de archivos del navegador no responde, se puede
importar pegando JSON o CSV en el panel. No son una publicación ni una edición de Wikidata. Para fotografías
de aportes, el borrador JSON incluye la imagen; las cuotas del navegador pueden
limitar su almacenamiento local.

Los estados verificados requieren identidad confirmada, fuente independiente y
contenido comprobados, revisor, fecha, evidencia, justificación e historial ligado
al valor propuesto. Una institución sin QID no cuenta para las mejoras oficiales.
El formulario ciudadano solo genera un archivo local. No se envía a un servidor.

## Taxonomía temática y auditoría de clasificación (tercera etapa)

Ver `docs/stage-3-classification-report.md`. Colores, iconos, nombres e identificadores de
las categorías (CN, CS, CA, CF, PL, MD) están centralizados en `config/taxonomy.json`.
La matriz comparativa está en `deliverables/matriz/` y las consultas de detección en
`queries/audit/`. Los identificadores internos no son QID de Wikidata ni una clasificación
oficial de UNESCO o Wikimedia.

## Verificación y versión de producción

```powershell
npm.cmd test
.\.venv\Scripts\python.exe -m unittest discover -s tests -p 'test_*.py' -v
npm.cmd run build
npm.cmd run preview
```

Preview sirve `dist/`, normalmente en http://127.0.0.1:4173/.
Después de actualizar capturas, recargar el navegador y volver a compilar si se
usa preview: el catálogo se conserva en memoria durante una visita.

## Módulos

- `src/domain/`: contratos, validación, búsqueda, filtros y exportación segura.
- `src/repositories/`: acceso a capturas y estados de extracción.
- `src/main.ts`: navegación, mapa Leaflet, tabla, fichas y secciones.
- `pipeline/`: extracción, normalización e inspección de originales.
- `queries/`: plantillas SPARQL; los archivos ejecutables con parámetros
  sustituidos se conservan en cada captura.
- `schemas/`: contratos JSON Schema, complementarios a TypeScript.
- `deliverables/<país>/`: consultas renderizadas, enlaces WDQS y conteos.
- `docs/`: metodología, contratos, licencias, QA e informe del bloque.

## Alcance de esta versión

Selección de tres países, mapa con clustering y desagrupación, búsqueda por
nombres/alias/ciudad/temática/QID, capas por procedencia, filtros combinables,
clasificaciones múltiples, fichas, tabla con registros sin coordenadas, CSV,
capturas JSON/GeoJSON, comparación lado a lado, auditoría interactiva,
propuestas, revisión local y enlaces WDQS ejecutados y validados.

El inventario ampliado incluye museos fuera del alcance científico y se etiqueta
como investigación. Los hallazgos automáticos no son propuestas verificadas.
La comparación externa y la revisión funcionan localmente. Participación tiene
exportación de borradores, sin recepción remota. Persistencia compartida,
autenticación y Supabase siguen pendientes. No se edita Wikidata.

No se ha configurado un remoto Git, publicado un sitio ni elegido una licencia
para el código en nombre del equipo. Los datos estructurados de Wikidata son CC0;
el directorio y las fotografías conservan sus condiciones independientes.
