# POCKETDENTAL PRO-3D — 3D Dental Education Studio

## Product scope

This edition is the isolated web/PWA development line for the POCKETDENTAL PRO-3D experience. It retains the existing clinical workspace, FDI chart, patient records and tagged radiograph workflow while developing a richer patient-facing 3D education experience.

## Core interaction

1. Open a patient's clinical chart.
2. Select one tooth from the FDI chart.
3. Open **Explain in 3D** for that exact FDI code.
4. Open the corresponding individual tooth model, with an option to return to the full-mouth/arch context.
5. Select a charted or educational condition and show a clearly labelled anatomical highlight.
6. Rotate, zoom, inspect layers and explore dentist-reviewed treatment explanations.
7. Switch to Patient Presentation Mode for a tablet or phone.

The selected FDI code, dentition type, surface, finding and treatment state must remain visible and must not silently change when switching views.

## Planned modules

### 1. Tooth library and selection
- Individually selectable permanent and primary teeth.
- Correct FDI mapping, laterality, arch and tooth morphology.
- Full-mouth, arch and isolated-tooth views.
- Explicit unsupported/missing-asset states; never highlight a different tooth as a fallback.

### 2. Anatomical layer explorer
- Enamel, dentin, pulp chamber, root canals, cementum, gingiva and supporting alveolar bone.
- Visibility toggles, transparency and cutaway/explode views where supported by the asset.
- Layers must be genuine separate meshes or validated material regions, not just UI toggles that imply unavailable anatomy.

### 3. Condition explorer
- Decay at appropriate depths, fracture/crack, restoration, periodontal and endodontic teaching states.
- Condition overlays must be tied to the selected tooth and relevant surface/region.
- Educational illustrations must be labelled as illustrative, not as an automated diagnosis or patient-specific scan.

### 4. Treatment explorer
- Filling, crown, root canal treatment and implant explanations.
- Step-by-step stages with dentist-reviewed text and clear distinction between proposed and completed care.
- No automatic treatment recommendation or diagnosis.

### 5. Patient presentation
- Large touch-friendly model and controls.
- Plain-language explanations with optional clinical detail for the dentist.
- Tablet and phone responsive layout; keyboard accessibility and reduced-motion consideration.

### 6. Patient imaging and comparison
- Keep the actual tagged patient RVG visible beside the educational model.
- Preserve the current explicit warning that the educational model is not the patient's anatomy and does not interpret the radiograph.
- Compare dated clinical chart records where available.
- Enable patient-specific 3D before/after comparison only when actual scan files and a validated registration workflow are available.

## Asset requirements and clinical governance

The current `web/public/models/teeth.glb` is a starting educational model. The current viewer maps selected permanent teeth from its structure IDs, but the present dataset does not cover primary teeth or third molars and does not establish independently switchable anatomical layers.

Before claiming complete tooth/layer coverage, add a properly licensed asset set with:
- documented licence and attribution;
- stable FDI/structure identifiers;
- separate named meshes or validated material regions for each required anatomical layer;
- adult and primary dentition coverage, including third molars;
- optimised GLB/glTF files and mobile performance budgets;
- clinical review of anatomy, condition overlays and patient-facing explanations.

Do not copy proprietary BoneBox assets, models, textures, text or interface design. Build an original experience using appropriately licensed assets.

## Delivery sequence

1. Audit and document the current model structure, viewer integration and patient chart data contract.
2. Establish the studio interaction shell: full-mouth/arch/individual-tooth navigation, patient mode and safe fallbacks.
3. Integrate the detailed licensed tooth and anatomical layer assets.
4. Add condition overlays and dentist-reviewed explanations.
5. Add treatment demonstrations.
6. Polish RVG side-by-side, dated comparison and tablet/mobile PWA behaviour.
7. Run typecheck, production build and Cloudflare preview checks before proposing deployment.

## Safety and correctness

- This is an educational aid for dentist-led explanations, not a diagnostic device.
- Never imply that a representative 3D model reproduces the patient's actual anatomy.
- Do not infer condition depth or anatomy from an RVG automatically.
- Keep clinical chart records and educational visual states distinct.
- Do not change the original branches, production deployment or database schema as part of this isolated development line without a separately reviewed change.
