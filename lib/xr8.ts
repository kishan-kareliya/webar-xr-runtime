/**
 * lib/xr8.ts
 *
 * Utilities for loading and starting the 8th Wall engine binary.
 *
 * The 8th Wall XR8 global is attached to window by /xr/xr.js (the distributed
 * engine binary). We need to wait for it to be ready before calling any XR8 APIs.
 *
 * HOW TO GET xr.js:
 *  1. Go to https://github.com/8thwall/engine
 *  2. Download the latest release zip
 *  3. Extract and copy xr.js + all accompanying files (chunks/, *.wasm) into /public/xr/
 *  4. Serve the app — Next.js will serve them from /xr/ automatically
 */

// ─── Type augmentation for window.XR8 ────────────────────────────────────────
// The 8th Wall engine exposes `window.XR8` as an untyped global.
// We declare a minimal interface here to get TypeScript to cooperate.
declare global {
  interface Window {
    XR8?: XR8Global
    XRExtras?: unknown
  }
}

export interface XR8Global {
  addCameraPipelineModules: (modules: CameraPipelineModule[]) => void
  run: (config: { canvas: HTMLCanvasElement }) => void
  stop: () => void
  isPaused: () => boolean
  resume: () => void
  GlTextureRenderer: {
    pipelineModule: () => CameraPipelineModule
  }
  Threejs: {
    pipelineModule: () => CameraPipelineModule
    xrScene: () => {
      scene: import('three').Scene
      camera: import('three').PerspectiveCamera
      renderer: import('three').WebGLRenderer
    }
  }
  XrController: {
    pipelineModule: () => CameraPipelineModule
    updateCameraProjectionMatrix: (opts: {
      origin: import('three').Vector3
      facing: import('three').Quaternion
    }) => void
    hitTest: (
      x: number,
      y: number,
      includedTypes?: string[]
    ) => HitTestResult[]
    recenter: () => void
  }
}

export interface CameraPipelineModule {
  name: string
  onStart?: (args: OnStartArgs) => void
  onUpdate?: (args: OnUpdateArgs) => void
  onCanvasSizeChange?: (args: { canvasWidth: number; canvasHeight: number }) => void
  onError?: (args: { error: Error }) => void
}

export interface OnStartArgs {
  canvas: HTMLCanvasElement
  canvasWidth: number
  canvasHeight: number
}

export interface OnUpdateArgs {
  processCpuResult: {
    reality?: {
      rotation: { x: number; y: number; z: number; w: number }
      position: { x: number; y: number; z: number }
      intrinsics: Float32Array | null
      trackingStatus: string
    }
  }
}

export interface HitTestResult {
  position: { x: number; y: number; z: number }
  rotation: { x: number; y: number; z: number; w: number }
  type: string
}

// ─── Engine loader ────────────────────────────────────────────────────────────

/**
 * Waits for window.XR8 to be populated by the async xr.js script tag.
 * Resolves immediately if XR8 is already present.
 */
export function waitForXR8(timeoutMs = 10_000): Promise<XR8Global> {
  return new Promise((resolve, reject) => {
    if (window.XR8) {
      resolve(window.XR8)
      return
    }

    const start = Date.now()
    const interval = setInterval(() => {
      if (window.XR8) {
        clearInterval(interval)
        resolve(window.XR8)
      } else if (Date.now() - start > timeoutMs) {
        clearInterval(interval)
        reject(
          new Error(
            'XR8 engine timed out. ' +
              'Make sure /public/xr/xr.js is present. ' +
              'Download from https://github.com/8thwall/engine'
          )
        )
      }
    }, 100)
  })
}

/**
 * Starts the 8th Wall camera pipeline with the given modules.
 * Call AFTER waitForXR8() resolves.
 */
export function startXR8(
  xr8: XR8Global,
  canvas: HTMLCanvasElement,
  modules: CameraPipelineModule[]
): void {
  xr8.addCameraPipelineModules([
    xr8.GlTextureRenderer.pipelineModule(), // Draws the camera feed to the canvas
    xr8.Threejs.pipelineModule(),           // Creates the Three.js AR scene bridge
    xr8.XrController.pipelineModule(),      // Enables SLAM world tracking
    ...modules,                             // Custom modules (our AR scene)
  ])

  xr8.run({ canvas })
}
