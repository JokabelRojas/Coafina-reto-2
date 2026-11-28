# Método y operación de la segunda etapa

## Entradas y procedencia

Se conservaron los originales. Importación por mapeo de columnas, hoja y fila de
encabezado: directorio 175 filas/29 columnas; RMI 148 filas/42 columnas (encabezado
en fila 5); cruce anterior 175 filas; selección operativa 12 filas. Cada registro
retiene archivo, hash SHA-256, hoja, fila, página PDF, fecha disponible, valores
originales y normalizados. Hay 510 filas de fuente, no 510 instituciones únicas.

El directorio y RMI comparten familia de procedencia institucional. El cruce y
la selección son análisis derivados. Ni sus coincidencias ni sus citas se convierten
automáticamente en corroboraciones independientes o en certificación UNESCO.

La importación conserva nulos, clasificaciones y decisiones previas en sus campos
originales. No interpreta automáticamente estados antiguos como decisiones de
este sistema. Los ID externos repetidos se preservan en registros distintos con
sufijo de fila. Los duplicados potenciales se señalan, sin eliminarlos.

## Comparación

La similitud combina nombres/aliases normalizados y tokens informativos para
reducir el peso de palabras comunes como «museo». Se incorporan país, territorio,
dominio web, dirección, distancia y administrador cuando existe. La titularidad
institucional del RMI no se confunde con el nombre de su administrador.

La puntuación es heurística, no una probabilidad de identidad ni un índice oficial
de calidad. Nombre y país por sí solos nunca confirman identidad. Se conservan
hasta tres alternativas con señales y contradicciones. Instituciones extranjeras
encontradas por nombre aparecen como contradicciones, no como instituciones de
Ecuador. Las clases de Wikidata no se proponen como instituciones.

La búsqueda oficial `wbsearchentities` se ejecutó sobre los 12 nombres y una
variante del MIC sin sigla. Se guardaron respuestas originales y 13 candidatos
de búsqueda, incluyendo distractores de otros países y una clase. La comparación
excluye la clase. No se sustituyó el inventario original ni se fusionaron registros.

Los candidatos de mejora exigen similitud de nombre de al menos 90 y ausencia
de contradicciones; aun así quedan sin identidad confirmada y sin verificación.
El riesgo de confundir un museo con el instituto que lo alberga bloquea propuestas
automáticas. La clasificación temática se propone como adición, sin borrar las
otras declaraciones P31. Direcciones históricas requieren corroboración actual.

## Resultados del bloque

- 159 alternativas de correspondencia para 113 registros externos, sin confirmar.
- 222 de los 335 registros comparados no tienen candidato sobre el umbral.
- 28 primeras alternativas tienen una señal adicional y se etiquetan probables,
  siempre sin identidad confirmada.
- 85 primeras alternativas quedan como casos automáticos dudosos.
- 10 borradores de mejora sobre 3 QID: Q27450178, Q6034022 y Q5334343.
- 0 verificaciones humanas y 0 ediciones de Wikidata.

La coincidencia genérica del museo paleontológico de Bolívar con Megaterio,
el museo del observatorio de Córdoba (Argentina), Puerto Ciencia (Argentina)
y el instituto INABIO permanecen como problemas de identidad/alcance; no generan
los borradores de mejora finales. No encontrar un candidato no demuestra que
una institución no exista en Wikidata.

## Separación de datos y revisión

El mapa técnico de Wikidata, los filtros educativos, la selección externa y las
propuestas son dimensiones separadas. Los registros externos conservan QID nulo;
no se dibujan coordenadas supuestas. Solo una decisión local documentada con
identidad confirmada puede conciliar su representación con un QID existente.

La tabla general conserva coordenadas ausentes incluso si está activada la
búsqueda por área. Los contadores distinguen puntos, QID y registros externos
sin conciliar; una institución puede tener varias posiciones.

Siete estados de propuestas, con revisor, fecha, justificación e historial. Una
importación no puede etiquetar como verificada una fila sin evidencia y decisión
documentadas. Los datos de entidad propuestos P31/P131/P17 requieren QID. Modificar
un valor después de revisarlo invalida su verificación. No hay autenticación:
el archivo de revisión es un registro del equipo, no una firma criptográfica.

## Licencias y publicación

Los archivos íntegros y los contenidos externos sin licencia comprobada solo se
sirven en el entorno local de desarrollo. Vite deniega acceso directo a las
carpetas privadas y ofrece una proyección sin las columnas originales de contacto.
La compilación excluye esas bases. Nunca exponer el servidor de desarrollo a Internet.

Las fotos P18 se consultan mediante Imageinfo de Commons y solo se muestran con
autor, licencia admitida, URL de licencia y página de origen. Ante un fallo o
metadatos insuficientes se conserva el gráfico propio. Esto no asigna CC0 a fotos.
Las fotos ciudadanas permanecen en un borrador local pendiente, con declaración
de derechos, autoría y licencia. No se publican al enviar el formulario.

Se consultaron la página institucional EPN y la ficha del museo de medicina de
Museos Quito el 27/11/2026 (Quito). Dos notas locales fechadas resumen contenidos
educativos y, para medicina, horarios/tarifa publicados; no certifican su vigencia
ni sustituyen la revisión humana. `data/research/source-checks.json` las conserva.

## Prueba educativa

Se generaron protocolo y plantillas, sin inventar participantes ni resultados.
La QA automatizada del agente no cuenta como prueba con docentes/estudiantes.
Responsabilidades reales conocidas: el equipo aportó las cuatro bases y los
documentos de evaluación; la implementación asistida creó los módulos y pruebas.
Nombres, decisiones y contribuciones individuales deben documentarlos los integrantes.
