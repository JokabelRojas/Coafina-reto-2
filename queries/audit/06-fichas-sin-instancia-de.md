# Mapa Vivo · Auditoría 06 — Fichas de museos sin «instancia de» (P31)

Una consulta SPARQL que recorra todas las etiquetas de un país supera el tiempo
límite de WDQS. Se usa la búsqueda de Wikidata (CirrusSearch), que admite
`haswbstatement`:

```
museo haswbstatement:P17=Q419 -haswbstatement:P31
museo haswbstatement:P17=Q717 -haswbstatement:P31
museo haswbstatement:P17=Q736 -haswbstatement:P31
```

Abrir en https://www.wikidata.org/w/index.php?search= con cada cadena.

Resultados del 2026-11-28 (UTC):

| País | QID | Ficha | Observación |
|---|---|---|---|
| Perú | Q24886220 | El museo del desierto y el mar /Museo de ITE | Solo P17. Invisible para cualquier consulta de museos (propuesta MV-02). |
| Venezuela | Q31871570 | Antiguo Museo Historico Militar | Solo P17, P625 y GeoNames. |
| Venezuela | Q106205136 | Hacienda La Trinidad | La descripción dice «museo», sin P31. |
| Ecuador | — | — | Sin resultados. |
