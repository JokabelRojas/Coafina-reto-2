# Revisión de clasificación (Reto 02)

Scripts de la revisión del 27–28 de noviembre de 2026. Se ejecutan desde la raíz del proyecto.

1. `MV_EXCEL_DIR=<carpeta con los tres Excel> python -I pipeline/classification_review/extract_sci.py`
   → `data/research/classification/sci_candidates.json` (privado, excluido de Git).
2. `curated.py` contiene las decisiones manuales: identidades, clasificaciones con evidencia,
   10 propuestas, observaciones y omisiones. Edítalo para cambiar una decisión.
3. `python -I pipeline/classification_review/build_classification.py` → `public/data/classification.json`
   (solo nombre, lugar, tipología y cita con página de las fuentes externas).
4. `node --experimental-strip-types pipeline/classification_review/export_classes.mjs`
   → clasificaciones calculadas con `src/domain/taxonomy.ts`.
5. `python -I pipeline/classification_review/build_matrix.py` → `deliverables/matriz/Matriz_comparativa_Mapa_Vivo.xlsx`.

Antes del paso 1, crear `data/research/classification/`. La taxonomía se configura en `config/taxonomy.json`.
