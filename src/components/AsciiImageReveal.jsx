import { useEffect, useRef, useState } from "react"
import useReducedMotion from "../lib/useReducedMotion.js"
import "./AsciiImageReveal.css"

const RAMP = " .:-=+*#%@"
const BAYER_4X4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const HOLD_MS = 550
const SWEEP_MS = 900

function bayerThreshold(col, row) {
  return (BAYER_4X4[(row % 4) * 4 + (col % 4)] + 0.5) / 16
}

function readThemePalette(element) {
  if (typeof getComputedStyle !== "function") {
    return {
      mantle: "#16161d",
      inkLow: "#938aa9",
      inkMid: "#7aa89f",
      inkHigh: "#7e9cd8",
    }
  }
  const styles = getComputedStyle(element || document.documentElement)
  return {
    mantle: styles.getPropertyValue("--mantle").trim() || "#16161d",
    inkLow: styles.getPropertyValue("--muted-foreground").trim() || "#938aa9",
    inkMid: styles.getPropertyValue("--terminal-teal").trim() || "#7aa89f",
    inkHigh: styles.getPropertyValue("--primary").trim() || "#7e9cd8",
  }
}

export default function AsciiImageReveal({ src, alt = "" }) {
  const reducedMotion = useReducedMotion()
  const [failed, setFailed] = useState(false)
  const [tainted, setTainted] = useState(false)
  const [imgLoaded, setImgLoaded] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [replayTick, setReplayTick] = useState(0)
  const [boxSize, setBoxSize] = useState({ width: 0, height: 0 })

  const containerRef = useRef(null)
  const imgRef = useRef(null)
  const canvasRef = useRef(null)
  const paletteRef = useRef(null)

  useEffect(() => {
    setFailed(false)
    setTainted(false)
    setImgLoaded(false)
    setRevealed(false)
  }, [src])

  useEffect(() => {
    const img = imgRef.current
    if (img && img.complete && img.naturalWidth > 0) {
      setImgLoaded(true)
    }
  }, [src])

  useEffect(() => {
    if (reducedMotion || typeof ResizeObserver === "undefined") return undefined
    const el = containerRef.current
    if (!el) return undefined

    const updateSize = () => {
      const rect = el.getBoundingClientRect()
      const width = Math.round(rect.width)
      const height = Math.round(rect.height)
      setBoxSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }))
    }

    updateSize()
    const observer = new ResizeObserver(updateSize)
    observer.observe(el)
    return () => observer.disconnect()
  }, [reducedMotion, failed])

  useEffect(() => {
    if (reducedMotion || failed || tainted || !imgLoaded || revealed) return undefined
    const container = containerRef.current
    const canvas = canvasRef.current
    const img = imgRef.current
    if (!container || !canvas || !img || !img.naturalWidth || !img.naturalHeight) return undefined

    const boxW = boxSize.width
    const boxH = boxSize.height
    const cellW = 7
    const cellH = 11
    const fontSize = 10
    const cols = Math.floor(boxW / cellW)
    const rows = Math.floor(boxH / cellH)
    if (boxW <= 0 || boxH <= 0 || cols <= 0 || rows <= 0) return undefined

    const sampleCanvas = document.createElement("canvas")
    sampleCanvas.width = cols
    sampleCanvas.height = rows
    const sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true })
    if (!sampleCtx) return undefined

    const scale = Math.max(boxW / img.naturalWidth, boxH / img.naturalHeight)
    const srcW = boxW / scale
    const srcH = boxH / scale
    sampleCtx.drawImage(img, 0, 0, srcW, srcH, 0, 0, cols, rows)

    let pixels
    try {
      pixels = sampleCtx.getImageData(0, 0, cols, rows).data
    } catch {
      setTainted(true)
      return undefined
    }

    const count = cols * rows
    const levels = new Uint8Array(count)
    const thresholds = new Float32Array(count)
    const colDenom = Math.max(1, cols - 1)

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const idx = row * cols + col
        const p = idx * 4
        const lum = (0.299 * pixels[p] + 0.587 * pixels[p + 1] + 0.114 * pixels[p + 2]) / 255
        levels[idx] = Math.min(9, Math.max(0, Math.round(lum * 9)))
        thresholds[idx] = 0.35 * bayerThreshold(col, row) + 0.65 * (col / colDenom)
      }
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.round(boxW * dpr)
    canvas.height = Math.round(boxH * dpr)
    const ctx = canvas.getContext("2d")
    if (!ctx) return undefined
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    paletteRef.current = readThemePalette(container)
    const themeObserver = typeof MutationObserver !== "undefined"
      ? new MutationObserver(() => {
        paletteRef.current = readThemePalette(container)
        if (!sweeping) drawFrame(0)
      })
      : null
    themeObserver?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-accent"],
    })

    const stepW = boxW / cols
    const stepH = boxH / rows
    const fillW = Math.ceil(stepW)
    const fillH = Math.ceil(stepH)
    let sweeping = false
    let rafId = 0
    let holdTimer = 0
    let sweepStart = 0

    function drawFrame(progress) {
      const palette = paletteRef.current || readThemePalette(container)
      ctx.clearRect(0, 0, boxW, boxH)
      ctx.font = `bold ${fontSize}px "JetBrains Mono", ui-monospace, monospace`
      ctx.textAlign = "center"
      ctx.textBaseline = "middle"

      for (let row = 0; row < rows; row++) {
        const y = row * stepH
        const cy = y + stepH * 0.5
        for (let col = 0; col < cols; col++) {
          const idx = row * cols + col
          if (progress > 0 && progress >= thresholds[idx]) continue
          const x = col * stepW
          ctx.fillStyle = palette.mantle
          ctx.fillRect(x, y, fillW, fillH)

          const level = levels[idx]
          if (level > 0) {
            ctx.fillStyle = level <= 3
              ? palette.inkLow
              : level <= 6
                ? palette.inkMid
                : palette.inkHigh
            ctx.fillText(RAMP[level], x + stepW * 0.5, cy)
          }
        }
      }
    }

    drawFrame(0)

    holdTimer = window.setTimeout(() => {
      sweeping = true
      sweepStart = performance.now()
      const step = (now) => {
        const progress = Math.min(1, (now - sweepStart) / SWEEP_MS)
        if (progress >= 1) {
          ctx.clearRect(0, 0, boxW, boxH)
          setRevealed(true)
          return
        }
        drawFrame(progress)
        rafId = window.requestAnimationFrame(step)
      }
      rafId = window.requestAnimationFrame(step)
    }, HOLD_MS)

    return () => {
      window.clearTimeout(holdTimer)
      if (rafId) window.cancelAnimationFrame(rafId)
      themeObserver?.disconnect()
    }
  }, [reducedMotion, failed, tainted, imgLoaded, revealed, replayTick, boxSize.width, boxSize.height])

  if (failed || !src) return null

  return (
    <div ref={containerRef} className="ascii-reveal">
      <img
        ref={imgRef}
        className="ascii-reveal__img"
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        onLoad={() => setImgLoaded(true)}
        onError={() => setFailed(true)}
      />
      {!reducedMotion && !tainted && !revealed ? (
        <canvas ref={canvasRef} aria-hidden="true" className="ascii-reveal__canvas" />
      ) : null}
      {!reducedMotion && !tainted && revealed ? (
        <button
          type="button"
          className="ascii-reveal__replay"
          aria-label="Replay ASCII reveal"
          onClick={() => {
            setRevealed(false)
            setReplayTick((count) => count + 1)
          }}
        >
          replay
        </button>
      ) : null}
    </div>
  )
}
