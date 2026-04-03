/**
 * components/ARScene.ts
 */

import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { CameraPipelineModule } from '@/lib/xr8'

const MODEL_PATH = '/models/food.glb'
const MODEL_TARGET_SCALE = 0.5
const SCALE_ANIM_DURATION_MS = 600

interface SceneState {
  surface: THREE.Mesh | null
  reticle: THREE.Mesh | null
  placedModel: THREE.Group | null
  isAnimating: boolean
  animStartTime: number
  loader: GLTFLoader
  hasPlaced: boolean
  onStatusChange: (status: ARStatus) => void
}

export type ARStatus =
  | 'scanning'
  | 'surface_found'
  | 'placed'
  | 'error'

export function createARScenePipelineModule(
  xr8: any,
  onStatusChange: (status: ARStatus) => void
): CameraPipelineModule {
  const state: SceneState = {
    surface: null,
    reticle: null,
    placedModel: null,
    isAnimating: false,
    animStartTime: 0,
    loader: new GLTFLoader(),
    hasPlaced: false,
    onStatusChange,
  }

  function initXrScene({ scene, camera, renderer }: any) {
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap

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

    const shadowGeo = new THREE.PlaneGeometry(20, 20)
    const shadowMat = new THREE.ShadowMaterial({ opacity: 0.4, transparent: true })
    state.surface = new THREE.Mesh(shadowGeo, shadowMat)
    state.surface.rotation.x = -Math.PI / 2
    state.surface.position.y = 0
    state.surface.receiveShadow = true
    scene.add(state.surface)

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

    camera.position.set(0, 3, 0)

    xr8.XrController.updateCameraProjectionMatrix({
      origin: camera.position,
      facing: camera.quaternion,
    })
  }

  function updateReticle(nx: number, ny: number) {
    if (!state.reticle) return

    const hits = xr8.XrController.hitTest(nx, ny, ['FEATURE_POINT'])
    let surface = hits.find((h: any) => 
      h.type === 'DETECTED_SURFACE' || h.type === 'ESTIMATED_SURFACE'
    )

    // Fallback for desktop testing (no real SLAM surfaces generated)
    if (!surface) {
      surface = {
        position: { x: 0, y: -1.5, z: -2 },
        rotation: { x: 0, y: 0, z: 0, w: 1 }
      }
    }

    if (surface) {
      state.reticle.position.set(surface.position.x, surface.position.y, surface.position.z)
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

  function placeModel(hit: any) {
    const { scene } = xr8.Threejs.xrScene()

    if (state.placedModel) {
      scene.remove(state.placedModel)
      state.placedModel = null
    }

    state.loader.load(
      MODEL_PATH,
      (gltf: any) => {
        const model = gltf.scene

        model.position.set(hit.position.x, hit.position.y, hit.position.z)
        model.quaternion.set(
          hit.rotation.x,
          hit.rotation.y,
          hit.rotation.z,
          hit.rotation.w
        )

        model.scale.setScalar(0.001)

        model.traverse((child: any) => {
          if (child.isMesh) {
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
      (err: any) => {
        console.error('[ARScene] Failed to load model:', err)
        onStatusChange('error')
      }
    )
  }

  function tickAnimation() {
    if (!state.isAnimating || !state.placedModel) return

    const elapsed = performance.now() - state.animStartTime
    const t = Math.min(elapsed / SCALE_ANIM_DURATION_MS, 1)

    const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t) * Math.cos((t * 10 - 0.75) * (2 * Math.PI) / 3)
    const s = 0.001 + eased * (MODEL_TARGET_SCALE - 0.001)
    state.placedModel.scale.setScalar(s)

    if (t >= 1) {
      state.isAnimating = false
      state.placedModel.scale.setScalar(MODEL_TARGET_SCALE)
    }
  }

  function handleTouch(e: TouchEvent) {
    if (e.touches.length === 2) {
      xr8.XrController.recenter()
      return
    }
    if (e.touches.length !== 1) return
    if (state.isAnimating) return

    const nx = e.touches[0].clientX / window.innerWidth
    const ny = e.touches[0].clientY / window.innerHeight

    const hits = xr8.XrController.hitTest(nx, ny, ['FEATURE_POINT'])
    let surface = hits.find((h: any) => 
      h.type === 'DETECTED_SURFACE' || h.type === 'ESTIMATED_SURFACE'
    )

    // Fallback for desktop testing
    if (!surface) {
      surface = {
        position: { x: 0, y: -1.5, z: -2 },
        rotation: { x: 0, y: 0, z: 0, w: 1 }
      }
    }

    if (surface) {
      placeModel(surface)
    }
  }

  return {
    name: 'ar-scene',

    onStart({ canvas }: any) {
      const { scene, camera, renderer } = xr8.Threejs.xrScene()
      initXrScene({ scene, camera, renderer })

      canvas.addEventListener('touchstart', handleTouch, { passive: true })
      canvas.addEventListener('touchmove', (e: any) => {
        // Only prevent default if we touch the canvas, avoiding global scroll locking
        if (e.cancelable) {
          e.preventDefault()
        }
      }, { passive: false })

      onStatusChange('scanning')
    },

    onUpdate() {
      // 0.5, 0.75 is the pattern intended for stable hit test
      updateReticle(0.5, 0.75)
      tickAnimation()
    },

    onCanvasSizeChange({ canvasWidth, canvasHeight }: any) {
      const { renderer, camera } = xr8.Threejs.xrScene()
      renderer.setSize(canvasWidth, canvasHeight)
      camera.aspect = canvasWidth / canvasHeight
      camera.updateProjectionMatrix()
    },

    onError({ error }: any) {
      console.error('[ARScene] Pipeline error:', error)
      onStatusChange('error')
    },
  }
}
