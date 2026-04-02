/**
 * app/ar/page.tsx
 *
 * The WebAR page. Must be a Client Component — it touches the DOM directly.
 *
 * Architecture:
 *  1. A <Script> tag loads the 8th Wall engine binary from /xr/xr.js
 *  2. useEffect waits for window.XR8 to be populated (waitForXR8)
 *  3. The AR scene pipeline module is registered and XR8.run() is called
 *  4. Cleanup on unmount calls XR8.stop()
 *
 * The canvas fills the viewport. All AR rendering happens inside it.
 */

'use client'

import { useEffect, useRef, useState } from 'react'
import Script from 'next/script'
import { waitForXR8, startXR8 } from '@/lib/xr8'
import { createARScenePipelineModule, ARStatus } from '@/components/ARScene'
import './ar.css'

// ─── Status message map ───────────────────────────────────────────────────────
const STATUS_MESSAGES: Record<ARStatus, string> = {
  scanning: '📷 Move camera slowly over a flat surface…',
  surface_found: '👆 Tap to place your food model',
  placed: '✅ Tap again to move it',
  error: '⚠️ Something went wrong — try reloading',
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function ARPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [status, setStatus] = useState<ARStatus>('scanning')
  const [error, setError] = useState<string | null>(null)
  const [engineReady, setEngineReady] = useState(false)

  // Detect unsupported environments (desktop, no camera API, etc.)
  useEffect(() => {
    const ua = navigator.userAgent
    const isMobile = /Android|iPhone|iPad|iPod/i.test(ua)
    if (!isMobile) {
      setError('This AR experience requires a mobile device with a camera.')
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Your browser does not support camera access. Try Chrome or Safari.')
    }
  }, [])

  // Load and start XR8 once the script tag has executed
  const handleEngineLoaded = () => {
    if (!canvasRef.current || error) return

    waitForXR8()
      .then((xr8) => {
        setEngineReady(true)
        const arModule = createARScenePipelineModule(xr8, setStatus)
        startXR8(xr8, canvasRef.current!, [arModule])
      })
      .catch((err: Error) => {
        console.error('[AR] Engine load failed:', err)
        setError(
          'Failed to load the AR engine. ' +
            'Make sure /public/xr/xr.js is in place. ' +
            err.message
        )
      })
  }

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (window.XR8 && !window.XR8.isPaused()) {
        window.XR8.stop()
      }
    }
  }, [])

  return (
    <>
      {/*
        Load the 8th Wall engine binary BEFORE the page renders.
        File must be at /public/xr/xr.js  (served as /xr/xr.js).
        See /public/xr/README.md for download instructions.
      */}
      <Script
        src="/xr/xr.js"
        strategy="beforeInteractive"
        onReady={handleEngineLoaded}
        onError={() =>
          setError(
            'Could not load /xr/xr.js. ' +
              'Download the 8th Wall engine binary from https://github.com/8thwall/engine ' +
              'and place it in /public/xr/.'
          )
        }
      />

      <main className="ar-root">
        {/* The camera + Three.js rendering target */}
        <canvas ref={canvasRef} id="camerafeed" className="ar-canvas" />

        {/* Status HUD — shown while scanning / after placement */}
        {!error && (
          <div className={`ar-status ${status === 'placed' ? 'ar-status--placed' : ''}`}>
            {STATUS_MESSAGES[status]}
          </div>
        )}

        {/* Error overlay */}
        {error && (
          <div className="ar-error" role="alert">
            <span className="ar-error__icon">⚠️</span>
            <p>{error}</p>
          </div>
        )}

        {/* Loading indicator (shown until engine pipeline starts) */}
        {!engineReady && !error && (
          <div className="ar-loading" aria-live="polite">
            <div className="ar-loading__spinner" />
            <p>Initialising AR…</p>
          </div>
        )}

        {/* Two-finger recenter hint */}
        {engineReady && status !== 'error' && (
          <div className="ar-hint">Two fingers to recenter</div>
        )}
      </main>
    </>
  )
}
