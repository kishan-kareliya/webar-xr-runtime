'use client'

import { useEffect, useRef, useState } from 'react'
import Script from 'next/script'
import { startXR8 } from '@/lib/xr8'
import { createARScenePipelineModule, ARStatus } from '@/components/ARScene'
import './ar.css'

const STATUS_MESSAGES: Record<ARStatus, string> = {
  scanning: '📷 Move camera slowly over a flat surface…',
  surface_found: '👆 Tap to place your food model',
  placed: '✅ Tap again to move it',
  error: '⚠️ Something went wrong — try reloading',
}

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

  useEffect(() => {
    if (error) return

    const startAR = () => {
      if (!canvasRef.current) return
      setEngineReady(true)
      const arModule = createARScenePipelineModule(window.XR8, setStatus)
      startXR8(window.XR8, canvasRef.current, [arModule])
    }

    if (window.XR8) {
      startAR()
    } else {
      window.addEventListener('xrloaded', startAR)
    }

    return () => {
      window.removeEventListener('xrloaded', startAR)
      if (window.XR8 && typeof window.XR8.isPaused === 'function' && !window.XR8.isPaused()) {
        try {
          window.XR8.stop()
        } catch (err) {
          // Ignore error on unmount
        }
      }
    }
  }, [error])

  return (
    <>
      <Script
        src="/xr/xr.js"
        strategy="beforeInteractive"
        data-preload-chunks="slam"
        onError={() =>
          setError(
            'Could not load /xr/xr.js. ' +
              'Download the 8th Wall engine binary from https://github.com/8thwall/engine ' +
              'and place it in /public/xr/.'
          )
        }
      />

      <main className="ar-root">
        <canvas 
          ref={canvasRef} 
          id="camerafeed" 
          className="ar-canvas" 
          style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', zIndex: -1 }}
          suppressHydrationWarning 
        />

        {/* Status HUD — shown while scanning / after placement */}
        {!error && engineReady && (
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
        {!error && (
          <div id="loading-overlay" className="ar-loading" style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: 9999, background: 'rgba(0,0,0,0.8)', color: 'white' }}>
            <div className="ar-loading__spinner" />
            <p>Point camera at a flat surface...</p>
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
