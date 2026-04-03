/**
 * lib/xr8.ts
 *
 * Utilities for loading and starting the 8th Wall engine binary.
 */

import * as THREE from 'three'

declare global {
  const XR8: any
  const XRExtras: any
  interface Window {
    XR8: any
    XRExtras: any
    THREE: any
  }
}

if (typeof window !== 'undefined') {
  window.THREE = THREE
}

export interface CameraPipelineModule {
  name: string
  onStart?: (args: any) => void
  onUpdate?: (args: any) => void
  onCanvasSizeChange?: (args: any) => void
  onError?: (args: any) => void
}

export function startXR8(
  xr8: any,
  canvas: HTMLCanvasElement,
  modules: CameraPipelineModule[]
): void {
  xr8.addCameraPipelineModules([
    xr8.GlTextureRenderer.pipelineModule(),
    xr8.Threejs.pipelineModule(),
    xr8.XrController.pipelineModule(),
    xr8.Canvas.pipelineModule(),
    ...modules,
  ])

  xr8.run({ canvas, allowedDevices: xr8.XrConfig.device().ANY })

  const loadingOverlay = document.getElementById('loading-overlay')
  if (loadingOverlay) {
    loadingOverlay.style.display = 'none'
  }
}
