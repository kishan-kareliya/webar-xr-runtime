/**
 * components/ARScene.ts
 *
 * Returns a Camera Pipeline Module for the 8th Wall engine.
 * Integrates Three.js for 3D rendering on top of the live camera feed.
 *
 * DESIGN CHOICES
 * - Anti-jitter: The 3D model is placed ONCE at the hit-test position on tap.
 *   Its world-space position is never updated after placement. XR8 keeps the
 *   scene stable by updating the camera transform each frame — not the object.
 * - Reticle: A ring mesh is updated each frame using XR8.XrController.hitTest()
 *   to show where the model will be placed. Hidden if no surface is detected.
 * - Scale animation: On placement, the model scales from near-zero to full size
 *   using a simple RAF-driven lerp (no TWEEN dependency).
 *
 * TO USE A DIFFERENT MODEL:
 *   Change MODEL_PATH below.  ↓
 */

import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type {
  CameraPipelineModule,
  HitTestResult,
  OnStartArgs,
  OnUpdateArgs,
  XR8Global,
} from '@/lib/xr8'

// ─── Configuration ─────────────────────────────────────────────────────────────
const MODEL_PATH = '/models/food.glb'   // ← Change this to swap the model
const MODEL_TARGET_SCALE = 0.5          // Real-world meters (approx). Tune to taste.
const SCALE_ANIM_DURATION_MS = 600      // Scale-in animation duration

// ─── State (module-scoped, reset on each mount) ────────────────────────────────
interface SceneState {
  surface: THREE.Mesh | null
  reticle: THREE.Mesh | null
  placedModel: THREE.Group | null
  isAnimating: boolean
  animStartTime: number
  loader: GLTFLoader
  raycaster: THREE.Raycaster
  tapPosition: THREE.Vector2
  hasPlaced: boolean
  onStatusChange: (status: ARStatus) => void
}

export type ARStatus =
  | 'scanning'       // Looking for surface
  | 'surface_found'  // Surface found, ready to place
  | 'placed'         // Model placed
  | 'error'

// ─── Factory ───────────────────────────────────────────────────────────────────
export function createARScenePipelineModule(
  xr8: XR8Global,
  onStatusChange: (status: ARStatus) => void
): CameraPipelineModule {
  const state: SceneState = {
    surface: null,
    reticle: null,
    placedModel: null,
    isAnimating: false,
    animStartTime: 0,
    loader: new GLTFLoader(),
    raycaster: new THREE.Raycaster(),
    tapPosition: new THREE.Vector2(),
    hasPlaced: false,
    onStatusChange,
  }

  // ── Scene initialisation ──────────────────────────────────────────────────
  function initXrScene({ scene, camera, renderer }: {
    scene: THREE.Scene
    camera: THREE.PerspectiveCamera
    renderer: THREE.WebGLRenderer
  }) {
    // Shadows
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap

    // Lighting — ambient + directional with shadow
    const ambient = new THREE.AmbientLight(0xffffff, 1.2)
    scene.add(ambient)

    const dirLight = new THREE.DirectionalLight(0xffffff, 2.0)
    dirLight.position.set(2, 6, 3)
    dirLight.castShadow = true
    dirLight.shadow.mapSize.set(1024, 1024)
    dirLight.shadow.camera.near = 0.1
    dirLight.shadow.camera.far = 50
    dirLight.shadow.camera.left = -5
    dirLight.shadow.camera.right = 5
    dirLight.shadow.camera.top = 5
    dirLight.shadow.camera.bottom = -5
    scene.add(dirLight)

    // Shadow-receiving plane at y=0 (invisible, only shows shadows)
    const shadowGeo = new THREE.PlaneGeometry(20, 20)
    const shadowMat = new THREE.ShadowMaterial({ opacity: 0.4, transparent: true })
    state.surface = new THREE.Mesh(shadowGeo, shadowMat)
    state.surface.rotation.x = -Math.PI / 2
    state.surface.position.y = 0
    state.surface.receiveShadow = true
    scene.add(state.surface)

    // Reticle — ring shown on detected surface
    const reticleGeo = new THREE.RingGeometry(0.08, 0.12, 32)
    const reticleMat = new THREE.MeshBasicMaterial({
      color: 0x00ffcc,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    })
    state.reticle = new THREE.Mesh(reticleGeo, reticleMat)
    state.reticle.rotation.x = -Math.PI / 2
    state.reticle.visible = false
    scene.add(state.reticle)

    // Camera starting position (must be above y=0)
    camera.position.set(0, 3, 0)

    // Sync XR8's 6DoF tracking with our Three.js camera
    xr8.XrController.updateCameraProjectionMatrix({
      origin: camera.position,
      facing: camera.quaternion,
    })
  }

  // ── Reticle update (called every frame) ───────────────────────────────────
  function updateReticle(nx: number, ny: number) {
    if (!state.reticle) return

    const hits: HitTestResult[] = xr8.XrController.hitTest(nx, ny, [
      'FEATURE_POINT',
      'ESTIMATED_SURFACE',
    ])

    if (hits.length > 0) {
      const hit = hits[0]
      state.reticle.position.set(hit.position.x, hit.position.y, hit.position.z)
      state.reticle.visible = !state.hasPlaced
      if (!state.hasPlaced) {
        onStatusChange('surface_found')
      }
    } else {
      state.reticle.visible = false
      if (!state.hasPlaced) {
        onStatusChange('scanning')
      }
    }
  }

  // ── Model placement ───────────────────────────────────────────────────────
  function placeModel(hit: HitTestResult) {
    const { scene } = xr8.Threejs.xrScene()

    // If already placed, remove previous
    if (state.placedModel) {
      scene.remove(state.placedModel)
      state.placedModel = null
    }

    state.loader.load(
      MODEL_PATH,
      (gltf: import('three/addons/loaders/GLTFLoader.js').GLTF) => {
        const model = gltf.scene

        // Position at hit-test world coords — never updated again (anti-jitter)
        model.position.set(hit.position.x, hit.position.y, hit.position.z)

        // Orient to hit-test surface normal
        model.quaternion.set(
          hit.rotation.x,
          hit.rotation.y,
          hit.rotation.z,
          hit.rotation.w
        )

        // Start invisible for scale-in animation
        model.scale.setScalar(0.001)

        // Enable shadows on all mesh children
        model.traverse((child: import('three').Object3D) => {
          if ((child as THREE.Mesh).isMesh) {
            child.castShadow = true
            child.receiveShadow = true
          }
        })

        scene.add(model)
        state.placedModel = model
        state.isAnimating = true
        state.animStartTime = performance.now()
        state.hasPlaced = true

        onStatusChange('placed')
      },
      undefined,
      (err: unknown) => {
        console.error('[ARScene] Failed to load model:', err)
        onStatusChange('error')
      }
    )
  }

  // ── Scale-in animation (RAF-driven lerp, no external dep) ─────────────────
  function tickAnimation() {
    if (!state.isAnimating || !state.placedModel) return

    const elapsed = performance.now() - state.animStartTime
    const t = Math.min(elapsed / SCALE_ANIM_DURATION_MS, 1)

    // Elastic ease-out approximation
    const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t) * Math.cos((t * 10 - 0.75) * (2 * Math.PI) / 3)
    const s = 0.001 + eased * (MODEL_TARGET_SCALE - 0.001)
    state.placedModel.scale.setScalar(s)

    if (t >= 1) {
      state.isAnimating = false
      state.placedModel.scale.setScalar(MODEL_TARGET_SCALE)
    }
  }

  // ── Touch handler (registered in onStart) ─────────────────────────────────
  function handleTouch(e: TouchEvent) {
    if (e.touches.length === 2) {
      // Two-finger tap recenters tracking
      xr8.XrController.recenter()
      return
    }
    if (e.touches.length !== 1) return

    // Don't place more models while one is animating in
    if (state.isAnimating) return

    const nx = e.touches[0].clientX / window.innerWidth
    const ny = e.touches[0].clientY / window.innerHeight

    const hits: HitTestResult[] = xr8.XrController.hitTest(nx, ny, [
      'FEATURE_POINT',
      'ESTIMATED_SURFACE',
    ])

    if (hits.length > 0) {
      placeModel(hits[0])
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // Pipeline Module API
  // ═══════════════════════════════════════════════════════════════════════════
  return {
    name: 'ar-scene',

    onStart({ canvas }: OnStartArgs) {
      const { scene, camera, renderer } = xr8.Threejs.xrScene()
      initXrScene({ scene, camera, renderer })

      // Touch — placement
      canvas.addEventListener('touchstart', handleTouch, { passive: true })

      // Prevent scroll/pinch from interfering with the AR canvas
      canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false })

      onStatusChange('scanning')
    },

    onUpdate({ processCpuResult }: OnUpdateArgs) {
      // Update reticle at screen center each frame (stable hitTest position)
      updateReticle(0.5, 0.5)

      // Tick scale-in animation
      tickAnimation()
    },

    onCanvasSizeChange({ canvasWidth, canvasHeight }: { canvasWidth: number; canvasHeight: number }) {
      const { renderer, camera } = xr8.Threejs.xrScene()
      renderer.setSize(canvasWidth, canvasHeight)
      camera.aspect = canvasWidth / canvasHeight
      camera.updateProjectionMatrix()
    },

    onError({ error }: { error: Error }) {
      console.error('[ARScene] Pipeline error:', error)
      onStatusChange('error')
    },
  }
}
