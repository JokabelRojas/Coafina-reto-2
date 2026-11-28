# Método de extracción y límites

## Selección

1. `scientific-table.rq`: `P31/P279*` hasta Q588140 o Q148319. Selección de país
   por P17 o por uno o más P131 seguidos de P17. P625 es opcional.
2. `museum-inventory.rq`: instancias de Q33506 o sus subclases para el mismo
   país. Es un inventario de investigación, no una colección de museos científicos.
3. `generic-museums.rq`: P31 explícito Q33506 sin pertenencia al alcance
   científico de la consulta. No implica que todas sus demás clases sean genéricas.
4. `counts-by-type.rq`: cuenta QID únicos por tipo declarado que enlaza con las
   raíces científicas, sobre los QID reales descubiertos por la primera consulta.
5. `classifications.rq`: captura clases y padres de ambas raíces.

El conteo usa una cohorte explícita para evitar recorrer de nuevo todo el grafo.
Los tipos no temáticos adicionales siguen en las fichas, pero no se suman en
este conteo científico. Una institución con varios tipos puede contarse en varias
filas. Los conteos se comparan en pruebas con la respuesta de descubrimiento.

Las consultas no garantizan cobertura de instituciones sin país ni relaciones
territoriales suficientes. No identifican por sí solas todos los museos omitidos
por mala clasificación. Esa investigación requiere directorios y evidencia.
No se filtra por supuesto funcionamiento actual: la presencia en Wikidata no
demuestra que una institución siga abierta. No se fusionan edificios e instituciones.

## Normalización

Se obtiene la API oficial `wbgetentities` en lotes de hasta 40 elementos para
etiquetas, descripciones, aliases y declaraciones. Se excluyen declaraciones
obsoletas y se usa rango preferente cuando existe, como en la proyección de
valores directos. Las respuestas originales conservan rangos, referencias y
calificadores para futuras revisiones; la interfaz no interpreta todavía toda
su semántica temporal. Se guardan ID de revisión y fechas de modificación.

P31, P17, P131 y P137 se mantienen como listas de entidades. P6375 conserva texto
e idioma. P625 admite múltiples coordenadas terrestres y conserva precisión;
GeoJSON usa [longitud, latitud]. Las instituciones sin geometría permanecen en
JSON y tabla. No se introduce 0,0 ni se geocodifican direcciones automáticamente.

Etiquetas y descripciones de español e inglés se conservan separadamente.
El respaldo visual al inglés o al QID no llena una etiqueta española ausente.
Los estados `no_statement`, `somevalue` y `novalue` son distintos. En esta versión
los filtros de disponibilidad agrupan valores no disponibles; no establecen
que todos sean errores corregibles.

## Ejecución y errores

Peticiones secuenciales con intervalo mínimo, un máximo de tres intentos para
errores de transporte/429/5xx y espera progresiva. Se respeta Retry-After numérico;
si exige más de 60 segundos se detiene para actualizar explícitamente después.
No se reintenta una consulta sintácticamente inválida. El manifiesto recoge
éxitos y el fallo terminal. Cada intento nuevo conserva sus archivos en una
carpeta separada. Un fallo nunca reemplaza el JSON válido con un conjunto vacío.

SPARQL y la API de entidades pueden reflejar momentos diferentes. Las capturas
documentan fechas de cada respuesta. Las futuras propuestas requieren comprobar
de nuevo la declaración actual antes de preparar una edición manual.

## Revisión pendiente

La inspección estructural del Excel no equivale a verificar sus 175 instituciones.
Las categorías originales no se traducirán automáticamente a clases de Wikidata.
Un nombre coincidente no confirma identidad. No hay decisiones humanas de
aprobación en este bloque ni se incluyen propuestas inventadas.
