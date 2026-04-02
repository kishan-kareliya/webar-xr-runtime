# WebAR — 8th Wall + Three.js + Next.js Implementation Plan

Post-Feb-2026, the 8th Wall hosted cloud platform is gone. SLAM/World Tracking is available only
through the **distributed engine binary** (`xr.js`) downloaded from
[github.com/8thwall/engine](https://github.com/8thwall/engine) and self-hosted.
This plan wires that binary into a Next.js App Router project with a Three.js render pipeline.

## User Review Required

> [!IMPORTANT]
> **Engine Binary**: The 8th Wall `xr.js` binary (and associated wasm/chunk files) must be
> **manually downloaded** from [github.com/8thwall/engine](https://github.com/8thwall/engine)
> and placed in `/public/xr/`. The binary is **free to use** (including commercially) under the
> 8th Wall distribution license but is **not open-source** and cannot be redistributed in altered
> form. The code will include clear instructions for this step.

> [!IMPORTANT]
> **food.glb placeholder**: `/public/models/food.glb` must be provided by you. The code will load
> from that path. We will create a placeholder README there.

> [!WARNING]
> **HTTPS required**: 8th Wall camera access requires HTTPS. For local dev, run
> `next dev --experimental-https` (Next.js 15+) or use a tunnel like ngrok.
> The app will not work over plain HTTP.

> [!NOTE]
> **XRExtras**: The legacy `xrextras.js` CDN is offline. We will implement equivalent
> loading-screen, error-handling, and "almost there" UX ourselves using minimal custom code.

---

## Proposed Changes

### Next.js Config

#### [MODIFY] [next.config.ts](file:///home/kishan/restaurant-ar-project/next.config.ts)
- Add `headers()` to set `Cross-Origin-Opener-Policy: same-origin` and
  `Cross-Origin-Embedder-Policy: require-corp` (required for SharedArrayBuffer / WASM used by xr.js)
- Keep `transpilePackages: ['three']`

---

### Engine Setup

#### [NEW] `public/xr/README.md`
Instructions for downloading the 8th Wall engine binary files into `/public/xr/`.
The engine is loaded via a `<script async src="/xr/xr.js">` tag.

#### [NEW] `public/models/README.md`
Instructions: place your `food.glb` file here. To use a different model, change the
`MODEL_PATH` constant in `components/ARScene.ts`.

---

### App Router Pages

#### [NEW] [app/ar/page.tsx](file:///home/kishan/restaurant-ar-project/app/ar/page.tsx)
- `'use client'` — entire AR experience is client-side
- Renders a single `<canvas id="camerafeed">` and injects the `xr.js` `<script>` tag
  dynamically via `next/script` with `strategy="beforeInteractive"` (loads before React hydration)
- Handles camera permission denial and unsupported device states
- Shows a loading overlay until XR8 is ready
- Imports and mounts `ARScene` pipeline module

#### [NEW] `app/ar/ar.css`
- Minimal styles: `canvas` fullscreen, reticle SVG overlay, status text

---

### Library

#### [NEW] [lib/xr8.ts](file:///home/kishan/restaurant-ar-project/lib/xr8.ts)
```typescript
// XR8 loader — waits for window.XR8 to be available
export const waitForXR8 = (): Promise<typeof window.XR8> => { ... }

// Starts the 8th Wall pipeline
export const startXR8 = (canvas: HTMLCanvasElement, modules: any[]) => {
  XR8.addCameraPipelineModules(modules)
  XR8.run({ canvas })
}
```

---

### Components

#### [NEW] [components/ARScene.ts](file:///home/kishan/restaurant-ar-project/components/ARScene.ts)
A factory function returning an XR8 Camera Pipeline Module object. Key methods:

| Hook | Responsibility |
|---|---|
| `onStart({ canvas })` | Init Three.js scene, camera, renderer; add lights; create transparent raycasting surface; create reticle mesh; load GLB (lazy) |
| `onUpdate({ processCpuResult })` | Sync Three.js camera from XR8 pose data; update TWEEN; render |
| `onCanvasSizeChange` | Resize renderer |
| `onError` | Surface errors to UI |

**Key design decisions:**
- **Anti-jitter**: Model is placed at hit-test world coordinates **once** on tap. It is NOT moved every frame. XR8 updates the underlying camera transform, not the model position.
- **Reticle**: A `THREE.RingGeometry` mesh rendered at the XR8 `hitTest` position each frame. Hidden if no surface found.
- **Hit-test placement**: Uses `XR8.XrController.hitTest(nx, ny, ['FEATURE_POINT', 'ESTIMATED_SURFACE'])` on tap. Returns world-space `position` + `rotation`. Model placed there, scale-in animated via TWEEN-style animation using `requestAnimationFrame`.
- **Model path**: `export const MODEL_PATH = '/models/food.glb'` — clearly marked for replacement.
- **Shadow plane**: `THREE.ShadowMaterial` plane at y=0.

**Pipeline modules registered:**
```
XR8.GlTextureRenderer.pipelineModule()   // Camera feed
XR8.Threejs.pipelineModule()             // Three.js bridge
XR8.XrController.pipelineModule()        // SLAM
ARScenePipelineModule()                  // Our custom module
```

---

## Verification Plan

### Automated Tests

```bash
# TypeScript type-check (no build artifacts needed)
cd /home/kishan/restaurant-ar-project
npx tsc --noEmit
```

```bash
# Next.js build (catches import/config errors)
npm run build
```

### Manual Verification (Mobile Required)

> [!NOTE]
> Since WebAR requires a camera + HTTPS on mobile, full testing must be done on a real device.

1. **Start dev server with HTTPS:**
   ```bash
   cd /home/kishan/restaurant-ar-project
   npm run dev -- --experimental-https
   ```
2. Expose via tunnel if needed:
   ```bash
   npx ngrok http 3000
   ```
3. Open `https://<tunnel-url>/ar` on **Android Chrome** and **iOS Safari**
4. Grant camera permission → verify camera feed appears
5. Move camera over a flat surface → verify **reticle** appears (ring on surface)
6. Tap screen → verify `food.glb` model appears with **scale-in animation**
7. Move device around → verify model **stays stable** (no jitter/floating)
8. Deny camera permission → verify error message is shown (no crash)
9. Open on desktop browser → verify "unsupported device" message is shown
