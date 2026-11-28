# Etapa 3 — Auditoría de clasificación y taxonomía temática de Mapa Vivo

28 de noviembre de 2026. Trabajo sobre la versión existente; no se eliminaron funciones.

## 1. Auditoría de Wikidata frente a las fuentes externas

Fuentes: los tres Excel del equipo (Ecuador 175 fichas, Perú 385, Venezuela 48) y Wikidata
(WDQS, `wbgetentities` y CirrusSearch, 28-11-2026 UTC).

| Resultado | Ecuador | Perú | Venezuela | Total |
|---|---|---|---|---|
| Alcance oficial (museo de ciencias + planetarios) | 2 | 14 | 7 | 23 |
| Museos genéricos con señales científicas (consulta 01) | 4 | 14 | 3 | 21 |
| Fichas fuera de la consulta (sin P31, P31 no museo) | 1 | 1 | 3 | 5 |
| Instituciones científicas sin ficha en Wikidata | 12 | 15 | 3 | 30 |
| Propuestas de mejora con QID y fuente | 3 | 6 | 1 | 10 |

Hallazgos principales:

- **Planetario Humboldt (Q3791776)** solo es «bien cultural»: Venezuela tiene 0 planetarios en la consulta oficial.
- **Q24886220** (Museo del Desierto y Mar de Ite) no tiene P31: no aparece en ninguna consulta de museos.
- **Museo Yavarí (Q133279031)** tiene P279 «museo marítimo»: está modelado como clase.
- 21 museos tienen P31 «museo» aunque su nombre o la fuente oficial indican ciencia.

Entregables: `deliverables/matriz/Matriz_comparativa_Mapa_Vivo.xlsx` (Resumen, Matriz, Propuestas,
Omisiones, Consultas SPARQL, Nota WikiProject, Taxonomía, Fuentes y método) y `queries/audit/`.
Ninguna propuesta se ha editado en Wikidata: falta la edición manual y su revisión.

## 2. Taxonomía jerárquica y múltiple

- `config/taxonomy.json`: archivo único con ramas, disciplinas, colores, iconos Lucide, PL, MD,
  clasificación pendiente y reglas de correspondencia (clase de Wikidata → disciplina; tipología
  externa → disciplina).
- `src/domain/taxonomy.ts`: clasificación por institución (rama y disciplina principal, ramas y
  disciplinas secundarias, etiquetas, tipo institucional, atributo MD, estado de auditoría) con
  procedencia separada: Wikidata, fuentes externas, Mapa Vivo y propuestas para Wikidata.
  Sin evidencia, la disciplina principal queda sin asignar.
- `public/data/classification.json`: revisiones manuales con evidencia, vínculos con las fuentes,
  fichas fuera de la consulta y omisiones (solo nombre, lugar, tipología y cita con página).

## 3. Interfaz

- Marcadores: un único marcador por institución (antes se dibujaba uno por cada coordenada).
  Color de la rama principal e icono de la disciplina; marcador PL para planetarios; insignia
  de capas para multidisciplinarios; marcador MD sin rama predominante; marcador neutral con «?»
  para clasificación pendiente; anillo discontinuo para posibles omisiones.
- Panel «Ramas y disciplinas»: casilla «Alcance oficial del reto», ramas desplegables,
  disciplinas individuales, OR/AND, planetarios, multidisciplinarios, pendientes, limpiar,
  contadores de instituciones únicas.
- Leyenda interactiva que muestra u oculta categorías; estadísticas por rama; chips en tarjetas,
  tabla y fichas; bloque «Clasificación temática» en la ficha con las cuatro procedencias.
- Alcance «Ciencia ampliada · oficial + posibles omisiones». El conteo oficial no cambia.
- Filtros sincronizados con URL (`tx`, `txm`, `lh`), lista, tabla, mapa, estadísticas y CSV.
- En vista de tabla se ocultan las capas superpuestas del mapa.

## 4. Pruebas

- `npm test`: 33 pruebas (21 anteriores + 12 nuevas de taxonomía): configuración, herencia de
  color, paleontología CN07 + CN03/CN05, PL, pendiente, MD, tipología, procedencia, OR/AND,
  conteo único, URL, conteos oficiales intactos y propuestas.
- `python -m unittest`: 16 pruebas, 3 omitidas (sin originales privados).
- `npm run build`: correcto.
- Navegador (Chromium sin interfaz, 1440 × 900 y 390 × 844): 25 comprobaciones aprobadas,
  incluidos conteos oficiales EC 2 / PE 14 / VE 7, lista = tabla = instituciones únicas,
  OR ⊇ AND, casilla indeterminada, leyenda, URL, estadísticas y ficha del Planetario Humboldt.
  Sin errores de JavaScript. Las teselas OSM no cargaron en el entorno de prueba (sin red);
  el aviso de cartografía es el comportamiento esperado.

Capturas: `docs/screenshots/`.

## 5. Pendiente

Edición manual y revisada de las 10 propuestas en Wikidata, con referencia; confirmar vigencia
de las omisiones (fuentes de 2019 y 2023); publicar la nota en el WikiProject; prueba con
docentes o estudiantes.
