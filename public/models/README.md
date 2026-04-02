# 3D Models

Place your GLB model files here.

## Required

- `food.glb` — the model loaded by the AR experience

## Using a different model

In `components/ARScene.ts`, change the `MODEL_PATH` constant:

```ts
// components/ARScene.ts  (line ~10)
const MODEL_PATH = '/models/food.glb'   // ← change this path
```

The path is relative to `/public/`, so `/models/food.glb` maps to `public/models/food.glb`.

## Tips

- Keep models small (< 5 MB) for fast mobile loading
- Use Draco compression if the model is large (`npm install -g gltf-transform`)
- Recommended scale: model real-world size should fit on a table (~0.5m wide)
