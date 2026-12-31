import { useEffect, useRef, useState } from "react"
import useReducedMotion from "../lib/useReducedMotion.js"
import "./TerminalArt.css"

const TWO_PI = Math.PI * 2
const KNOT_U_STEPS = 320
const KNOT_V_STEPS = 36
const KNOT_VERTEX_COUNT = KNOT_U_STEPS * KNOT_V_STEPS
const KNOT_TUBE_RADIUS = 0.56
const KNOT_CAM_DIST = 9.2
const KNOT_RAMP = ".,-~:;=!*#$%@"
const KNOT_INIT_A = 0.48
const KNOT_INIT_B = 0.35
const CELL_RATIO = 13 / 8.4

function normalize3(x, y, z) {
  const len = Math.hypot(x, y, z) || 1
  return [x / len, y / len, z / len]
}

const [L1X, L1Y, L1Z] = normalize3(-0.46, 0.56, 0.69)
const [HX, HY, HZ] = normalize3(L1X, L1Y, L1Z + 1)
const [L2X, L2Y, L2Z] = normalize3(0.65, -0.45, 0.25)

function evalTrefoilFrenet(t) {
  const ct = Math.cos(t)
  const st = Math.sin(t)
  const c2 = Math.cos(2 * t)
  const s2 = Math.sin(2 * t)
  const c3 = Math.cos(3 * t)
  const s3 = Math.sin(3 * t)

  const cx = st + 2 * s2
  const cy = ct - 2 * c2
  const cz = -1.18 * s3

  const tx0 = ct + 4 * c2
  const ty0 = -st + 4 * s2
  const tz0 = -3.54 * c3
  const [tx, ty, tz] = normalize3(tx0, ty0, tz0)

  const ax = -st - 8 * s2
  const ay = -ct + 8 * c2
  const az = 10.62 * s3

  const [bx, by, bz] = normalize3(
    ty * az - tz * ay,
    tz * ax - tx * az,
    tx * ay - ty * ax,
  )

  const nx = by * tz - bz * ty
  const ny = bz * tx - bx * tz
  const nz = bx * ty - by * tx

  return { cx, cy, cz, nx, ny, nz, bx, by, bz }
}

const KNOT_PX = new Float32Array(KNOT_VERTEX_COUNT)
const KNOT_PY = new Float32Array(KNOT_VERTEX_COUNT)
const KNOT_PZ = new Float32Array(KNOT_VERTEX_COUNT)
const KNOT_NX = new Float32Array(KNOT_VERTEX_COUNT)
const KNOT_NY = new Float32Array(KNOT_VERTEX_COUNT)
const KNOT_NZ = new Float32Array(KNOT_VERTEX_COUNT)
const KNOT_PHASE = new Float32Array(KNOT_VERTEX_COUNT)
const KNOT_WEAVE = new Float32Array(KNOT_VERTEX_COUNT)

for (let ti = 0; ti < KNOT_U_STEPS; ti++) {
  const phase = ti / KNOT_U_STEPS
  const t = phase * TWO_PI
  const f = evalTrefoilFrenet(t)
  const baseIdx = ti * KNOT_V_STEPS
  for (let vi = 0; vi < KNOT_V_STEPS; vi++) {
    const v = (vi / KNOT_V_STEPS) * TWO_PI
    const cv = Math.cos(v)
    const sv = Math.sin(v)
    const nx = cv * f.nx + sv * f.bx
    const ny = cv * f.ny + sv * f.by
    const nz = cv * f.nz + sv * f.bz
    const idx = baseIdx + vi
    KNOT_PX[idx] = f.cx + KNOT_TUBE_RADIUS * nx
    KNOT_PY[idx] = f.cy + KNOT_TUBE_RADIUS * ny
    KNOT_PZ[idx] = f.cz + KNOT_TUBE_RADIUS * nz
    KNOT_NX[idx] = nx
    KNOT_NY[idx] = ny
    KNOT_NZ[idx] = nz
    KNOT_PHASE[idx] = phase
    KNOT_WEAVE[idx] = Math.sin(3 * v + 12 * t)
  }
}

export function trefoilSample(t, v, angle = 0) {
  const f = evalTrefoilFrenet(t)
  const cv = Math.cos(v)
  const sv = Math.sin(v)
  const nx0 = cv * f.nx + sv * f.bx
  const ny0 = cv * f.ny + sv * f.by
  const nz0 = cv * f.nz + sv * f.bz
  const x0 = f.cx + KNOT_TUBE_RADIUS * nx0
  const y0 = f.cy + KNOT_TUBE_RADIUS * ny0
  const z0 = f.cz + KNOT_TUBE_RADIUS * nz0
  const ca = Math.cos(angle)
  const sa = Math.sin(angle)
  const x = x0 * ca + z0 * sa
  const y = y0
  const z = -x0 * sa + z0 * ca
  const rnx = nx0 * ca + nz0 * sa
  const rnz = -nx0 * sa + nz0 * ca
  const diff = Math.max(0, rnx * L1X + ny0 * L1Y + rnz * L1Z)
  const shade = Math.max(0, Math.min(1, 0.16 + 0.84 * diff))
  const glyph = KNOT_RAMP[Math.min(KNOT_RAMP.length - 1, Math.floor(shade * KNOT_RAMP.length))]
  const opacity = 0.52 + 0.48 * shade
  return { x, y, z, glyph, opacity }
}

function getKnotMetrics() {
  if (typeof window === "undefined") {
    return { cols: 60, rows: 38, fontSize: 9.6 }
  }
  const w = window.innerWidth
  const h = window.innerHeight
  if (w >= 1440 && h >= 860) {
    return { cols: 70, rows: 44, fontSize: 11.2 }
  }
  if (w >= 768) {
    return { cols: 60, rows: 38, fontSize: 9.6 }
  }
  return { cols: 48, rows: 30, fontSize: 7.4 }
}

function computeKnot(rotX, rotY, tick, cols, rows, zBuf, glyphIdxBuf, opacityBuf, toneBuf) {
  zBuf.fill(-999)
  glyphIdxBuf.fill(-1)

  const rotZ = 0.22 * Math.sin(tick * 0.016)
  const cx = Math.cos(rotX)
  const sx = Math.sin(rotX)
  const cy = Math.cos(rotY)
  const sy = Math.sin(rotY)
  const cz = Math.cos(rotZ)
  const sz = Math.sin(rotZ)

  // Rotation matrix R = Rz(rotZ) * Rx(rotX) * Ry(rotY)
  const m00 = cz * cy + sz * sx * sy
  const m01 = -sz * cx
  const m02 = cz * sy - sz * sx * cy
  const m10 = sz * cy - cz * sx * sy
  const m11 = cz * cx
  const m12 = sz * sy + cz * sx * cy
  const m20 = -cx * sy
  const m21 = sx
  const m22 = cx * cy

  const centerCol = (cols - 1) * 0.5
  const centerRow = (rows - 1) * 0.5
  const scaleX = cols * 1.06
  const scaleY = scaleX / CELL_RATIO
  const p1 = (tick * 0.0042) % 1
  const p2 = (p1 + 0.5) % 1
  const pulseWidth = 0.085
  const rampMax = KNOT_RAMP.length - 1

  for (let i = 0; i < KNOT_VERTEX_COUNT; i++) {
    const nx0 = KNOT_NX[i]
    const ny0 = KNOT_NY[i]
    const nz0 = KNOT_NZ[i]
    const rnz = m20 * nx0 + m21 * ny0 + m22 * nz0
    if (rnz < -0.18) continue

    const px0 = KNOT_PX[i]
    const py0 = KNOT_PY[i]
    const pz0 = KNOT_PZ[i]
    const rx = m00 * px0 + m01 * py0 + m02 * pz0
    const ry = m10 * px0 + m11 * py0 + m12 * pz0
    const rz = m20 * px0 + m21 * py0 + m22 * pz0

    const invZ = 1 / (KNOT_CAM_DIST - rz)
    const col = Math.round(centerCol + scaleX * rx * invZ)
    const row = Math.round(centerRow - scaleY * ry * invZ)
    if (col < 0 || col >= cols || row < 0 || row >= rows) continue

    const bufIdx = row * cols + col
    if (rz <= zBuf[bufIdx]) continue

    const rnx = m00 * nx0 + m01 * ny0 + m02 * nz0
    const rny = m10 * nx0 + m11 * ny0 + m12 * nz0

    const ndl1 = rnx * L1X + rny * L1Y + rnz * L1Z
    const diffuse = ndl1 > 0 ? ndl1 : 0
    const ndh = rnx * HX + rny * HY + rnz * HZ
    const spec = ndh > 0 ? Math.pow(ndh, 12) : 0
    const ndl2 = rnx * L2X + rny * L2Y + rnz * L2Z
    const fresnelBase = 1 - (rnz > 0 ? rnz : 0)
    const rim = Math.pow(fresnelBase, 2.4) * Math.max(0, 0.35 + 0.65 * ndl2)
    const depth = Math.max(0, Math.min(1, (rz + 3.4) / 6.8))

    const phase = KNOT_PHASE[i]
    let d1 = Math.abs(phase - p1)
    if (d1 > 0.5) d1 = 1 - d1
    let d2 = Math.abs(phase - p2)
    if (d2 > 0.5) d2 = 1 - d2
    const pulse1 = d1 < pulseWidth ? 0.5 + 0.5 * Math.cos((d1 / pulseWidth) * Math.PI) : 0
    const pulse2 = d2 < pulseWidth ? 0.72 * (0.5 + 0.5 * Math.cos((d2 / pulseWidth) * Math.PI)) : 0
    const pulse = pulse1 > pulse2 ? pulse1 : pulse2

    const rawShade =
      0.08 +
      0.56 * diffuse +
      0.42 * spec +
      0.24 * rim +
      0.18 * depth +
      0.26 * pulse +
      0.055 * KNOT_WEAVE[i]
    const shade = rawShade < 0 ? 0 : rawShade > 1 ? 1 : rawShade

    zBuf[bufIdx] = rz
    glyphIdxBuf[bufIdx] = Math.min(rampMax, Math.floor(shade * KNOT_RAMP.length))
    opacityBuf[bufIdx] = Math.min(1, 0.52 + 0.48 * shade + 0.14 * (spec + pulse))

    if (spec > 0.26 || (pulse > 0.48 && depth > 0.38) || (shade > 0.78 && depth > 0.45)) {
      toneBuf[bufIdx] = 3
    } else if (shade > 0.48 || (depth > 0.55 && shade > 0.34)) {
      toneBuf[bufIdx] = 2
    } else if (shade > 0.22 || rim > 0.28) {
      toneBuf[bufIdx] = 1
    } else {
      toneBuf[bufIdx] = 0
    }
  }
}

// Character-cell Braille grid for --donut and --lattice: 2x4 subpixels per cell -> 72x72 virtual canvas
const COLS = 36
const ROWS = 18
const DOT_COLS = COLS * 2
const DOT_ROWS = ROWS * 4
const DOT_BITS = [
  [0x01, 0x08],
  [0x02, 0x10],
  [0x04, 0x20],
  [0x40, 0x80],
]

const TORUS_J_STEPS = []
for (let j = 0; j < 6.28; j += 0.12) {
  const cosJ = Math.cos(j)
  TORUS_J_STEPS.push({ cosJ, sinJ: Math.sin(j), h: cosJ + 2.08 })
}
const TORUS_I_STEPS = []
for (let i = 0; i < 6.28; i += 0.05) {
  TORUS_I_STEPS.push({ cosI: Math.cos(i), sinI: Math.sin(i) })
}

const PHI = (1 + Math.sqrt(5)) / 2
const LATTICE_NODES = [
  [-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0],
  [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI],
  [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1],
  [0, 0, 0],
]
const LATTICE_EDGES = []
for (let i = 0; i < 12; i++) {
  for (let j = i + 1; j < 12; j++) {
    const dx = LATTICE_NODES[i][0] - LATTICE_NODES[j][0]
    const dy = LATTICE_NODES[i][1] - LATTICE_NODES[j][1]
    const dz = LATTICE_NODES[i][2] - LATTICE_NODES[j][2]
    if (Math.hypot(dx, dy, dz) < 2.2) LATTICE_EDGES.push([i, j])
  }
  if (i % 2 === 0) LATTICE_EDGES.push([i, 12])
}
const LATTICE_PROJ = LATTICE_NODES.map(() => ({ x: 0, y: 0, z: 0 }))

function plotDot(px, py, tone, z, bits, tones, zBuf) {
  const x = Math.round(px)
  const y = Math.round(py)
  if (x < 0 || x >= DOT_COLS || y < 0 || y >= DOT_ROWS) return
  const cellIdx = (y >> 2) * COLS + (x >> 1)
  bits[cellIdx] |= DOT_BITS[y & 3][x & 1]
  if (z > zBuf[cellIdx]) {
    zBuf[cellIdx] = z
    tones[cellIdx] = tone
  }
}

function drawBrailleLine(a, b, bits, tones, zBuf, pulsePos, stepStride = 1) {
  const steps = Math.max(12, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)))
  for (let s = 0; s <= steps; s += stepStride) {
    const t = s / steps
    const px = a.x + (b.x - a.x) * t
    const py = a.y + (b.y - a.y) * t
    const pz = a.z + (b.z - a.z) * t
    const nearPulse = pulsePos != null && Math.abs(t - pulsePos) < 0.09
    const tone = nearPulse ? 3 : pz > 0.25 ? 2 : pz > -0.35 ? 1 : 0
    plotDot(px, py, tone, nearPulse ? pz + 2 : pz, bits, tones, zBuf)
  }
}

function computeLattice(A, B, tick, bits, tones, zBuf) {
  bits.fill(0)
  tones.fill(0)
  zBuf.fill(-99)
  const cosA = Math.cos(A)
  const sinA = Math.sin(A)
  const cosB = Math.cos(B)
  const sinB = Math.sin(B)
  const halfW = DOT_COLS / 2
  const halfH = DOT_ROWS / 2

  for (let k = 0; k < LATTICE_NODES.length; k++) {
    const [nx, ny, nz] = LATTICE_NODES[k]
    const x1 = nx * cosB - nz * sinB
    const z1 = nx * sinB + nz * cosB
    const y2 = ny * cosA - z1 * sinA
    const z2 = ny * sinA + z1 * cosA
    const scale = 1 / (5.0 + z2)
    const p = LATTICE_PROJ[k]
    p.x = halfW + x1 * 72 * scale
    p.y = halfH - y2 * 72 * scale
    p.z = -z2
  }

  for (let edgeIdx = 0; edgeIdx < LATTICE_EDGES.length; edgeIdx++) {
    const [u, v] = LATTICE_EDGES[edgeIdx]
    const pulse = (tick * 0.025 + edgeIdx * 0.17) % 1
    const isCoreEdge = u === 12 || v === 12
    drawBrailleLine(LATTICE_PROJ[u], LATTICE_PROJ[v], bits, tones, zBuf, pulse, isCoreEdge ? 2 : 1)
  }

  for (let idxNode = 0; idxNode < LATTICE_PROJ.length; idxNode++) {
    const p = LATTICE_PROJ[idxNode]
    const isCore = idxNode === 12
    const tone = isCore ? 3 : p.z > 0.25 ? 3 : p.z > -0.25 ? 2 : 1
    const zBoost = p.z + 1.5
    plotDot(p.x, p.y, tone, zBoost, bits, tones, zBuf)
    plotDot(p.x - 1, p.y, tone, zBoost, bits, tones, zBuf)
    plotDot(p.x + 1, p.y, tone, zBoost, bits, tones, zBuf)
    plotDot(p.x, p.y - 1, tone, zBoost, bits, tones, zBuf)
    plotDot(p.x, p.y + 1, tone, zBoost, bits, tones, zBuf)
    if (isCore) {
      plotDot(p.x - 1, p.y - 1, 3, zBoost + 1, bits, tones, zBuf)
      plotDot(p.x + 1, p.y + 1, 3, zBoost + 1, bits, tones, zBuf)
    }
  }
}

function computeTorus(A, B, bits, tones, zBuf) {
  bits.fill(0)
  tones.fill(0)
  zBuf.fill(-99)
  const cosA = Math.cos(A)
  const sinA = Math.sin(A)
  const cosB = Math.cos(B)
  const sinB = Math.sin(B)
  const halfW = DOT_COLS / 2
  const halfH = DOT_ROWS / 2

  for (let ji = 0; ji < TORUS_J_STEPS.length; ji++) {
    const { cosJ, sinJ, h } = TORUS_J_STEPS[ji]
    const sinJCosA = sinJ * cosA
    const sinJSinA = sinJ * sinA
    const cosJCosA = cosJ * cosA
    const cosJSinA = cosJ * sinA
    const baseD = sinJCosA + 5.2

    for (let ii = 0; ii < TORUS_I_STEPS.length; ii++) {
      const { cosI, sinI } = TORUS_I_STEPS[ii]
      const sinIH = sinI * h
      const D = 1 / (sinIH * sinA + baseD)
      const t = sinIH * cosA - sinJSinA
      const cosIH = cosI * h
      const px = halfW + 46 * D * (cosIH * cosB - t * sinB)
      const py = halfH + 46 * D * (cosIH * sinB + t * cosB)
      const lum = 8 * ((sinJSinA - sinI * cosJCosA) * cosB - sinI * cosJSinA - sinJCosA - cosI * cosJ * sinB)
      if (lum < -2) continue
      const shadeIdx = Math.max(0, Math.min(11, Math.floor(lum)))
      const tone = shadeIdx > 8 ? 3 : shadeIdx > 5 ? 2 : shadeIdx > 2 ? 1 : 0
      plotDot(px, py, tone, D, bits, tones, zBuf)
    }
  }
}

const MODES = [
  { id: "knot", label: "--knot" },
  { id: "torus", label: "--donut" },
  { id: "neural", label: "--lattice" },
]

export default function TerminalArt({ active = true }) {
  const reducedMotion = useReducedMotion()
  const [mode, setMode] = useState("knot")
  const [paused, setPaused] = useState(false)
  const [inView, setInView] = useState(true)
  const [pageVisible, setPageVisible] = useState(true)
  const shouldAnimate = Boolean(active) && !reducedMotion && !paused && inView && pageVisible
  const stageRef = useRef(null)
  const canvasRef = useRef(null)
  const drawRef = useRef(null)
  const stateRef = useRef({
    knotA: KNOT_INIT_A,
    knotB: KNOT_INIT_B,
    velKnotA: 0,
    velKnotB: 0,
    knotTick: 0,
    a: 0.72,
    b: 0.42,
    velA: 0,
    velB: 0,
    tick: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
  })

  useEffect(() => {
    const updateVisibility = () => setPageVisible(document.visibilityState !== "hidden")
    updateVisibility()
    document.addEventListener("visibilitychange", updateVisibility)

    const stage = stageRef.current
    let observer = null
    if (stage && typeof IntersectionObserver === "function") {
      observer = new IntersectionObserver(
        (entries) => {
          const last = entries[entries.length - 1]
          setInView(Boolean(last?.isIntersecting))
        },
        { threshold: 0.01 },
      )
      observer.observe(stage)
    }

    return () => {
      observer?.disconnect()
      document.removeEventListener("visibilitychange", updateVisibility)
    }
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    const stage = stageRef.current
    if (!canvas || !stage) return undefined
    const ctx = canvas.getContext("2d")
    if (!ctx) return undefined

    const bits = new Uint8Array(COLS * ROWS)
    const tones = new Uint8Array(COLS * ROWS)
    const brailleZBuf = new Float32Array(COLS * ROWS)

    let knotCols = 60
    let knotRows = 38
    let knotZBuf = new Float32Array(knotCols * knotRows)
    let knotGlyphIdxBuf = new Int8Array(knotCols * knotRows)
    let knotOpacityBuf = new Float32Array(knotCols * knotRows)
    let knotToneBuf = new Uint8Array(knotCols * knotRows)

    let palette = ["#7a7a8c", "#7e9cd8", "#7aa89f", "#e6c384"]
    let accentColor = "#e6c384"
    let fontSpec = '400 9.6px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
    let knotFontBold = '600 9.6px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
    const size = { width: 0, height: 0, dpr: 1, knotCellW: 5.76, knotCellH: 5.76 * CELL_RATIO, cellW: 0, cellH: 0 }

    const atlasCanvas = typeof document !== "undefined" ? document.createElement("canvas") : null
    const atlasCtx = atlasCanvas ? atlasCanvas.getContext("2d") : null
    const atlasMeta = { spriteW: 0, spriteH: 0, ready: false }
    let atlasDirty = true

    function syncMetrics() {
      const m = getKnotMetrics()
      if (m.cols !== knotCols || m.rows !== knotRows) {
        knotCols = m.cols
        knotRows = m.rows
        knotZBuf = new Float32Array(knotCols * knotRows)
        knotGlyphIdxBuf = new Int8Array(knotCols * knotRows)
        knotOpacityBuf = new Float32Array(knotCols * knotRows)
        knotToneBuf = new Uint8Array(knotCols * knotRows)
      }

      fontSpec = `400 ${m.fontSize}px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`
      knotFontBold = `600 ${m.fontSize}px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`
      ctx.font = fontSpec
      const measuredW = ctx.measureText("M").width || m.fontSize * 0.6
      const knotCellH = measuredW * CELL_RATIO
      const displayW = Math.ceil(knotCols * measuredW)
      const displayH = Math.ceil(knotRows * knotCellH)
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const targetW = Math.round(displayW * dpr)
      const targetH = Math.round(displayH * dpr)

      const changed =
        size.width !== displayW ||
        size.height !== displayH ||
        size.dpr !== dpr ||
        size.knotCellW !== measuredW

      size.width = displayW
      size.height = displayH
      size.dpr = dpr
      size.knotCellW = measuredW
      size.knotCellH = knotCellH
      size.cellW = displayW / COLS
      size.cellH = displayH / ROWS

      stage.style.width = `${displayW}px`
      stage.style.height = `${displayH}px`

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW
        canvas.height = targetH
      }
      if (changed) atlasDirty = true
      return changed
    }

    function rebuildAtlas() {
      if (!atlasCanvas || !atlasCtx || !size.width || !size.height) {
        atlasMeta.ready = false
        atlasDirty = false
        return
      }
      const tileW = Math.ceil(size.cellW) + 2
      const tileH = Math.ceil(size.cellH) + 2
      const spriteW = Math.max(2, Math.round(tileW * size.dpr))
      const spriteH = Math.max(4, Math.round(tileH * size.dpr))

      atlasCanvas.width = 32 * spriteW
      atlasCanvas.height = 32 * spriteH
      atlasCtx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0)
      atlasCtx.clearRect(0, 0, 32 * tileW, 32 * tileH)

      const padX = (tileW - size.cellW) * 0.5
      const padY = (tileH - size.cellH) * 0.5
      const colX = [padX + size.cellW * 0.28, padX + size.cellW * 0.72]
      const rowY = [
        padY + size.cellH * 0.14,
        padY + size.cellH * 0.38,
        padY + size.cellH * 0.62,
        padY + size.cellH * 0.86,
      ]
      const radius = Math.max(0.95, Math.min(size.cellW * 0.16, size.cellH * 0.095))

      for (let tone = 0; tone < 4; tone++) {
        atlasCtx.fillStyle = palette[tone] || palette[0]
        atlasCtx.beginPath()
        for (let mask = 1; mask < 256; mask++) {
          const id = (tone << 8) | mask
          const ox = (id & 31) * tileW
          const oy = (id >> 5) * tileH
          for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 2; c++) {
              if (mask & DOT_BITS[r][c]) {
                const cx = ox + colX[c]
                const cy = oy + rowY[r]
                atlasCtx.moveTo(cx + radius, cy)
                atlasCtx.arc(cx, cy, radius, 0, Math.PI * 2)
              }
            }
          }
        }
        atlasCtx.fill()
      }

      atlasMeta.spriteW = spriteW
      atlasMeta.spriteH = spriteH
      atlasMeta.ready = true
      atlasDirty = false
    }

    function readPalette() {
      const style = getComputedStyle(document.documentElement)
      accentColor = style.getPropertyValue("--primary").trim() || "#e6c384"
      palette = [
        style.getPropertyValue("--muted-foreground").trim() || "#7a7a8c",
        style.getPropertyValue("--terminal-blue").trim() || "#7e9cd8",
        style.getPropertyValue("--terminal-teal").trim() || "#7aa89f",
        accentColor,
      ]
      atlasDirty = true
    }

    function drawFrame() {
      if (!size.width || !size.height) return
      const s = stateRef.current

      if (mode === "knot") {
        computeKnot(s.knotA, s.knotB, s.knotTick, knotCols, knotRows, knotZBuf, knotGlyphIdxBuf, knotOpacityBuf, knotToneBuf)
        ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0)
        ctx.clearRect(0, 0, size.width, size.height)
        ctx.textAlign = "center"
        ctx.textBaseline = "middle"
        const cw = size.knotCellW
        const ch = size.knotCellH
        for (let tone = 0; tone < 4; tone++) {
          ctx.font = tone === 3 ? knotFontBold : fontSpec
          ctx.fillStyle = palette[tone] || accentColor
          for (let row = 0; row < knotRows; row++) {
            const py = (row + 0.5) * ch
            const rowOff = row * knotCols
            for (let col = 0; col < knotCols; col++) {
              const idx = rowOff + col
              const gIdx = knotGlyphIdxBuf[idx]
              if (gIdx < 0 || knotToneBuf[idx] !== tone) continue
              ctx.globalAlpha = knotOpacityBuf[idx]
              ctx.fillText(KNOT_RAMP[gIdx], (col + 0.5) * cw, py)
            }
          }
        }
        ctx.font = fontSpec
        ctx.globalAlpha = 1
        return
      }

      if (atlasDirty) rebuildAtlas()
      if (mode === "neural") computeLattice(s.a, s.b, s.tick, bits, tones, brailleZBuf)
      else computeTorus(s.a, s.b, bits, tones, brailleZBuf)

      if (atlasMeta.ready && atlasCanvas) {
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        const { spriteW, spriteH } = atlasMeta
        const halfSpriteW = spriteW * 0.5
        const halfSpriteH = spriteH * 0.5
        const stepX = size.cellW * size.dpr
        const stepY = size.cellH * size.dpr

        for (let y = 0; y < ROWS; y++) {
          const rowOffset = y * COLS
          const dy = Math.round((y + 0.5) * stepY - halfSpriteH)
          for (let x = 0; x < COLS; x++) {
            const idx = x + rowOffset
            const mask = bits[idx]
            if (!mask) continue
            const id = (tones[idx] << 8) | mask
            const dx = Math.round((x + 0.5) * stepX - halfSpriteW)
            ctx.drawImage(
              atlasCanvas,
              (id & 31) * spriteW,
              (id >> 5) * spriteH,
              spriteW,
              spriteH,
              dx,
              dy,
              spriteW,
              spriteH,
            )
          }
        }
        return
      }

      ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0)
      ctx.clearRect(0, 0, size.width, size.height)
      const radius = Math.max(0.95, Math.min(size.cellW * 0.16, size.cellH * 0.095))
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          const idx = x + y * COLS
          const mask = bits[idx]
          if (!mask) continue
          ctx.fillStyle = palette[tones[idx]] || palette[0]
          const ox = x * size.cellW
          const oy = y * size.cellH
          ctx.beginPath()
          for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 2; c++) {
              if (mask & DOT_BITS[r][c]) {
                const cx = ox + size.cellW * (c === 0 ? 0.28 : 0.72)
                const cy = oy + size.cellH * (0.14 + r * 0.24)
                ctx.moveTo(cx + radius, cy)
                ctx.arc(cx, cy, radius, 0, Math.PI * 2)
              }
            }
          }
          ctx.fill()
        }
      }
    }

    drawRef.current = drawFrame
    readPalette()
    syncMetrics()
    drawFrame()

    let cancelled = false
    if (typeof document !== "undefined" && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (cancelled) return
        syncMetrics()
        drawFrame()
      })
    }

    const themeObserver = new MutationObserver(() => {
      readPalette()
      drawFrame()
    })
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-accent"] })

    let resizeRafId = 0
    const onResize = () => {
      if (resizeRafId) return
      resizeRafId = window.requestAnimationFrame(() => {
        resizeRafId = 0
        if (syncMetrics()) drawFrame()
      })
    }
    window.addEventListener("resize", onResize)

    if (!shouldAnimate) {
      return () => {
        cancelled = true
        drawRef.current = null
        if (resizeRafId) window.cancelAnimationFrame(resizeRafId)
        themeObserver.disconnect()
        window.removeEventListener("resize", onResize)
      }
    }

    let rafId = 0
    let lastDraw = null
    const minAutoFrameMs = 33.3

    function step(now) {
      rafId = window.requestAnimationFrame(step)
      if (typeof document !== "undefined" && document.hidden) {
        lastDraw = now
        return
      }
      const s = stateRef.current
      if (!s.dragging && lastDraw !== null && now - lastDraw < minAutoFrameMs) return
      const dt = lastDraw === null ? 1 / 30 : Math.max(0, Math.min(0.08, (now - lastDraw) / 1000))
      lastDraw = now

      if (!s.dragging) {
        const damping = Math.pow(0.94, dt * 60)
        if (mode === "knot") {
          s.knotB += (0.56 + s.velKnotB) * dt
          s.knotA += (0.34 + s.velKnotA) * dt
          s.velKnotB *= damping
          s.velKnotA *= damping
          s.knotTick += dt * 36
        } else {
          const autoA = mode === "torus" ? 0.85 : 0.42
          const autoB = mode === "torus" ? 0.52 : 0.65
          s.a += (autoA + s.velA) * dt
          s.b += (autoB + s.velB) * dt
          s.velA *= damping
          s.velB *= damping
          s.tick += dt * 36
        }
      }
      drawFrame()
    }

    rafId = window.requestAnimationFrame(step)
    return () => {
      cancelled = true
      drawRef.current = null
      if (resizeRafId) window.cancelAnimationFrame(resizeRafId)
      window.cancelAnimationFrame(rafId)
      themeObserver.disconnect()
      window.removeEventListener("resize", onResize)
    }
  }, [shouldAnimate, mode])

  function onPointerDown(event) {
    const s = stateRef.current
    s.dragging = true
    s.lastX = event.clientX
    s.lastY = event.clientY
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  function onPointerMove(event) {
    const s = stateRef.current
    if (!s.dragging) return
    const dx = event.clientX - s.lastX
    const dy = event.clientY - s.lastY
    s.lastX = event.clientX
    s.lastY = event.clientY
    if (mode === "knot") {
      s.knotB += dx * 0.012
      s.knotA += dy * 0.012
      s.velKnotB = dx * 0.24
      s.velKnotA = dy * 0.24
    } else {
      s.b += dx * 0.012
      s.a += dy * 0.012
      s.velB = dx * 0.28
      s.velA = dy * 0.28
    }
    if (!shouldAnimate) drawRef.current?.()
  }

  function onPointerUp() {
    stateRef.current.dragging = false
  }

  return (
    <div className="terminal-art">
      <div
        ref={stageRef}
        className="terminal-art__stage"
        aria-hidden="true"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        title="Drag to spin"
      >
        <canvas ref={canvasRef} className="terminal-art__canvas" />
      </div>

      <div className="terminal-art__controls" role="group" aria-label="ASCII visual mode">
        {MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            className="terminal-art__mode"
            aria-pressed={mode === item.id}
            onClick={() => setMode(item.id)}
          >
            {item.label}
          </button>
        ))}
        <button
          type="button"
          className="terminal-art__pause"
          aria-pressed={paused}
          aria-label={paused ? "Resume ASCII animation" : "Pause ASCII animation"}
          onClick={() => setPaused((v) => !v)}
        >
          {paused ? "▸" : "‖"}
        </button>
      </div>
    </div>
  )
}
