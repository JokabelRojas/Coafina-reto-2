# Contratos v1

`src/domain/types.ts` define los contratos que consume la interfaz.
`schemas/dataset.schema.json` y `schemas/institution.schema.json` documentan el
formato de intercambio. La validación ligera del navegador comprueba versión,
país, QID únicos, listas esenciales, coordenadas y metadatos; las pruebas de
integración reconcilian manifiestos, hashes, conteos y geometrías.

La unidad institucional de Wikidata es QID. Cada ubicación GeoJSON tiene ID
`QID:índice`, lo que permite múltiples puntos sin duplicar la institución en los
contadores ni en el listado. Las filas de resultados SPARQL no se usan como
conteo de instituciones.

Los registros externos de la fase siguiente tendrán ID local, QID opcional,
valores originales, valores normalizados, archivo/hash/hoja/fila/página y fuente.
No se convertirán en nuevas instituciones de Wikidata por no tener coincidencia.

Modelos reservados `Proposal`, `Evidence` y `ReviewEvent`: estados borrador,
pendiente, necesita evidencia, aprobado localmente y rechazado. Son contratos,
no un servicio de persistencia. La aprobación local nunca implica edición remota.

Disponibilidad por país: captura Wikidata (estado dinámico), directorio externo
(configuración) y auditoría verificada (configuración independiente). Ecuador
tiene originales disponibles sin importar; Perú y Venezuela no tienen directorios
incorporados. Ningún país tiene auditoría humana verificada en este bloque.
