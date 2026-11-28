# Comprobaciones del primer bloque

Fecha: 27 de noviembre de 2026. Entorno: Windows, Node 22.17.1, npm 10.9.2,
Python 3.13.5, Git 2.56.0.windows.3.

## Automáticas

- `npm test`: 6 pruebas, todas correctas.
- `python -m unittest discover -s tests -p 'test_*.py' -v`: 6 pruebas,
  todas correctas. El mensaje `TimeoutError: TEST ONLY` pertenece a una prueba
  que simula un fallo y confirma que el catálogo válido no se sobrescribe.
- `npm run build`: TypeScript sin errores y producción construida con Vite 6.4.6.
- `python -m pipeline.extract` con capturas existentes: reutiliza los tres
  países, sin nuevas peticiones.
- Verificación contra API oficial: 14 identificadores y etiquetas inglesas
  coincidentes. Respuesta original y manifiesto guardados.
- SHA-256 de respuestas originales, conteos únicos, raíces científicas y GeoJSON
  comparados con los resultados normalizados de los tres países.
- Originales externos copiados sin modificación; exclusión de Git comprobada.

Las primeras pruebas de integración fallaron mientras todavía faltaba `pe.json`;
se volvieron a ejecutar y pasaron tras completar su extracción. No se omitió ni
se sustituyó ese país para conseguir un resultado favorable.

## Navegador

Servidor local HTTP 200 en 127.0.0.1:5173. Se verificaron selección de país,
mapa Leaflet, teselas OSM, marcadores y atribución visible. Se probaron Ecuador,
Venezuela y Perú, búsqueda por QID, cambio de alcance, filtros de información,
tabla y apertura de fichas. Se revisaron secciones pendientes y metodología.

Caso comprobado: Q47113507, Museo de Zoología de la Universidad del Azuay,
permanece en tabla y ficha sin coordenadas; no recibe una ubicación inventada.

Viewport móvil: 390 × 844, mapa, menú inferior, listado alternativo y filtro de
registros sin coordenadas. El viewport se restauró después de la comprobación.
Prueba manual de teclado: Tab al selector, Enter abre la ficha de un marcador,
Escape la cierra y se restaura el foco. Se corrigió la activación de marcadores
durante QA y se volvió a comprobar en producción.

CSV descargado desde producción con filtro de Perú sin coordenadas: tres filas,
Q96748166, Q68736714 y Q133279031; las tres conservan coordenadas vacías.
Se comprobó el archivo descargado con el lector CSV de Python.

No equivale a una auditoría exhaustiva de accesibilidad ni a pruebas de todos los
navegadores. Los fallos reales de extracción iniciales (504, 400 y 502) se conservan
en sus capturas/logs; las tres capturas publicadas pertenecen a ejecuciones completas.
