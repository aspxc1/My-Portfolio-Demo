import { useEffect, useRef, useState } from "react"
import useReducedMotion from "../lib/useReducedMotion.js"
import "./TerminalArt.css"

const TWO_PI = Math.PI * 2
const KNOT_SEGMENTS = 220
const KNOT_MAJOR_R = 2.05
const KNOT_MINOR_R = 0.88
const KNOT_Z_AMP = 1.01
const KNOT_TUBE_RADIUS = 0.48
const KNOT_CAM_DIST = 8.4
const KNOT_RAMP = "·.,:`-~=+*ox#%@"
const KNOT_SHADE_STEPS = 16
const KNOT_INIT_A = 0.56
const KNOT_INIT_B = 0.28
const CELL_RATIO = 13 / 8.4

function normalize3(x, y, z) {
  const len = Math.hypot(x, y, z) || 1
  return [x / len, y / len, z / len]
}

function parseCssColor(str, fallback = [230, 195, 132]) {
  if (!str) return fallback
  const s = str.trim()
  if (s.startsWith("#")) {
    if (s.length === 4) {
      return [
        parseInt(s[1] + s[1], 16),
        parseInt(s[2] + s[2], 16),
        parseInt(s[3] + s[3], 16),
      ]
    }
    if (s.length >= 7) {
      return [
        parseInt(s.slice(1, 3), 16),
        parseInt(s.slice(3, 5), 16),
        parseInt(s.slice(5, 7), 16),
      ]
    }
  }
  const m = s.match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i)
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])]
  return fallback
}

function mixRgb(a, b, t) {
  const u = 1 - t
  return [
    Math.round(a[0] * u + b[0] * t),
    Math.round(a[1] * u + b[1] * t),
    Math.round(a[2] * u + b[2] * t),
  ]
}

function buildKnotPalette(mutedStr, blueStr, tealStr, primaryStr, fgStr) {
  const muted = parseCssColor(mutedStr, [163, 158, 141])
  const blue = parseCssColor(blueStr, [133, 163, 222])
  const teal = parseCssColor(tealStr, [127, 176, 167])
  const primary = parseCssColor(primaryStr, [230, 195, 132])
  const fg = parseCssColor(fgStr, [220, 215, 186])
  const crest = mixRgb(primary, fg, 0.55)
  const out = new Array(KNOT_SHADE_STEPS)

  for (let i = 0; i < KNOT_SHADE_STEPS; i++) {
    let rgb
    let alpha
    if (i <= 3) {
      const t = i / 3
      rgb = mixRgb(muted, blue, t)
      alpha = 0.48 + (0.72 - 0.48) * t
    } else if (i <= 8) {
      const t = (i - 4) / 4
      rgb = mixRgb(blue, teal, t)
      alpha = 0.76 + (0.92 - 0.76) * t
    } else if (i <= 12) {
      const t = (i - 9) / 3
      rgb = mixRgb(teal, primary, t)
      alpha = 0.94 + (1 - 0.94) * t
    } else {
      const t = (i - 13) / 2
      rgb = mixRgb(primary, crest, t)
      alpha = 1
    }
    out[i] = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(3)})`
  }
  return out
}

const [L1X, L1Y, L1Z] = normalize3(-0.45, 0.58, 0.68)
const [HX, HY, HZ] = normalize3(L1X, L1Y, L1Z + 1)
const [L2X, L2Y, L2Z] = normalize3(0.65, -0.45, 0.25)

function evalTrefoilFrenet(t) {
  const c2 = Math.cos(2 * t)
  const s2 = Math.sin(2 * t)
  const c3 = Math.cos(3 * t)
  const s3 = Math.sin(3 * t)

  const rho = KNOT_MAJOR_R + KNOT_MINOR_R * c3
  const cx = rho * c2
  const cy = rho * s2
  const cz = KNOT_Z_AMP * s3

  const drho = -3 * KNOT_MINOR_R * s3
  const tx0 = drho * c2 - 2 * rho * s2
  const ty0 = drho * s2 + 2 * rho * c2
  const tz0 = 3 * KNOT_Z_AMP * c3
  const [tx, ty, tz] = normalize3(tx0, ty0, tz0)

  const d2rho = -9 * KNOT_MINOR_R * c3
  const ax = (d2rho - 4 * rho) * c2 - 4 * drho * s2
  const ay = (d2rho - 4 * rho) * s2 + 4 * drho * c2
  const az = -9 * KNOT_Z_AMP * s3

  let bx0 = ty * az - tz * ay
  let by0 = tz * ax - tx * az
  let bz0 = tx * ay - ty * ax
  if (Math.hypot(bx0, by0, bz0) < 1e-5) {
    bx0 = Math.abs(tz) < 0.9 ? -ty : 0
    by0 = Math.abs(tz) < 0.9 ? tx : -tz
    bz0 = Math.abs(tz) < 0.9 ? 0 : ty
  }
  const [bx, by, bz] = normalize3(bx0, by0, bz0)

  const nx = by * tz - bz * ty
  const ny = bz * tx - bx * tz
  const nz = bx * ty - by * tx

  return { cx, cy, cz, tx, ty, tz, nx, ny, nz, bx, by, bz }
}

const KNOT_CX = new Float32Array(KNOT_SEGMENTS)
const KNOT_CY = new Float32Array(KNOT_SEGMENTS)
const KNOT_CZ = new Float32Array(KNOT_SEGMENTS)
const KNOT_TX = new Float32Array(KNOT_SEGMENTS)
const KNOT_TY = new Float32Array(KNOT_SEGMENTS)
const KNOT_TZ = new Float32Array(KNOT_SEGMENTS)
const KNOT_NX = new Float32Array(KNOT_SEGMENTS)
const KNOT_NY = new Float32Array(KNOT_SEGMENTS)
const KNOT_NZ = new Float32Array(KNOT_SEGMENTS)
const KNOT_BX = new Float32Array(KNOT_SEGMENTS)
const KNOT_BY = new Float32Array(KNOT_SEGMENTS)
const KNOT_BZ = new Float32Array(KNOT_SEGMENTS)
const KNOT_PHASE = new Float32Array(KNOT_SEGMENTS)
const KNOT_SIN12T = new Float32Array(KNOT_SEGMENTS)
const KNOT_COS12T = new Float32Array(KNOT_SEGMENTS)

for (let i = 0; i < KNOT_SEGMENTS; i++) {
  const phase = i / KNOT_SEGMENTS
  const t = phase * TWO_PI
  const f = evalTrefoilFrenet(t)
  KNOT_CX[i] = f.cx
  KNOT_CY[i] = f.cy
  KNOT_CZ[i] = f.cz
  KNOT_TX[i] = f.tx
  KNOT_TY[i] = f.ty
  KNOT_TZ[i] = f.tz
  KNOT_NX[i] = f.nx
  KNOT_NY[i] = f.ny
  KNOT_NZ[i] = f.nz
  KNOT_BX[i] = f.bx
  KNOT_BY[i] = f.by
  KNOT_BZ[i] = f.bz
  KNOT_PHASE[i] = phase
  KNOT_SIN12T[i] = Math.sin(12 * t)
  KNOT_COS12T[i] = Math.cos(12 * t)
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
  const shade = Math.max(0, Math.min(1, 0.14 + 0.86 * diff))
  const glyph = KNOT_RAMP[Math.min(KNOT_RAMP.length - 1, Math.floor(shade * KNOT_RAMP.length))]
  const opacity = 0.48 + 0.52 * shade
  return { x, y, z, glyph, opacity }
}

function getKnotMetrics() {
  if (typeof window === "undefined") {
    return { cols: 72, rows: 44, fontSize: 8.0 }
  }
  const w = window.innerWidth
  const h = window.innerHeight
  if (w >= 1440 && h >= 860) {
    return { cols: 84, rows: 52, fontSize: 9.35 }
  }
  if (w >= 768) {
    return { cols: 72, rows: 44, fontSize: 8.0 }
  }
  return { cols: 54, rows: 34, fontSize: 6.6 }
}

function computeKnot(rotX, rotY, tick, cols, rows, bufs) {
  const { zBuf, nxBuf, nyBuf, nzBuf, phaseBuf, weaveBuf, glyphIdxBuf, shadeLevelBuf } = bufs
  zBuf.fill(-999)
  glyphIdxBuf.fill(-1)

  const rotZ = 0.18 * Math.sin(tick * 0.012)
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
  const scaleX = cols * 1.02
  const scaleY = scaleX / CELL_RATIO
  const maxCol = cols - 1
  const maxRow = rows - 1

  // Pass 1: Analytical sphere-envelope tube rasterization (zero vertex-splatting jitter)
  for (let i = 0; i < KNOT_SEGMENTS; i++) {
    const px0 = KNOT_CX[i]
    const py0 = KNOT_CY[i]
    const pz0 = KNOT_CZ[i]
    const rcx = m00 * px0 + m01 * py0 + m02 * pz0
    const rcy = m10 * px0 + m11 * py0 + m12 * pz0
    const rcz = m20 * px0 + m21 * py0 + m22 * pz0

    const invZ = 1 / (KNOT_CAM_DIST - rcz)
    const screenX = centerCol + scaleX * rcx * invZ
    const screenY = centerRow - scaleY * rcy * invZ
    const radX = KNOT_TUBE_RADIUS * scaleX * invZ
    const radY = KNOT_TUBE_RADIUS * scaleY * invZ
    if (radX < 0.25 || radY < 0.25) continue

    const colStart = Math.max(0, Math.ceil(screenX - radX))
    const colEnd = Math.min(maxCol, Math.floor(screenX + radX))
    const rowStart = Math.max(0, Math.ceil(screenY - radY))
    const rowEnd = Math.min(maxRow, Math.floor(screenY + radY))
    if (colStart > colEnd || rowStart > rowEnd) continue

    const tx0 = KNOT_TX[i]
    const ty0 = KNOT_TY[i]
    const tz0 = KNOT_TZ[i]
    const rtx = m00 * tx0 + m01 * ty0 + m02 * tz0
    const rty = m10 * tx0 + m11 * ty0 + m12 * tz0
    const rtz = m20 * tx0 + m21 * ty0 + m22 * tz0

    const nx0 = KNOT_NX[i]
    const ny0 = KNOT_NY[i]
    const nz0 = KNOT_NZ[i]
    const rnx = m00 * nx0 + m01 * ny0 + m02 * nz0
    const rny = m10 * nx0 + m11 * ny0 + m12 * nz0
    const rnz = m20 * nx0 + m21 * ny0 + m22 * nz0

    const bx0 = KNOT_BX[i]
    const by0 = KNOT_BY[i]
    const bz0 = KNOT_BZ[i]
    const rbx = m00 * bx0 + m01 * by0 + m02 * bz0
    const rby = m10 * bx0 + m11 * by0 + m12 * bz0
    const rbz = m20 * bx0 + m21 * by0 + m22 * bz0

    const phase = KNOT_PHASE[i]
    const sin12t = KNOT_SIN12T[i]
    const cos12t = KNOT_COS12T[i]
    const invRadX = 1 / radX
    const invRadY = 1 / radY

    for (let row = rowStart; row <= rowEnd; row++) {
      const dy = (row - screenY) * invRadY
      const dy2 = dy * dy
      if (dy2 >= 1) continue
      const rowOff = row * cols
      const nyBase = -dy

      for (let col = colStart; col <= colEnd; col++) {
        const dx = (col - screenX) * invRadX
        const d2 = dx * dx + dy2
        if (d2 >= 1) continue

        const snz = Math.sqrt(1 - d2)
        const z = rcz + KNOT_TUBE_RADIUS * snz
        const idx = rowOff + col
        if (z <= zBuf[idx]) continue

        // Project sphere normal orthogonal to local tangent for smooth cylindrical shading
        const dotT = dx * rtx + nyBase * rty + snz * rtz
        let nnx = dx - dotT * rtx
        let nny = nyBase - dotT * rty
        let nnz = snz - dotT * rtz
        const nLen = Math.hypot(nnx, nny, nnz) || 1
        nnx /= nLen
        nny /= nLen
        nnz /= nLen

        const sinV = nnx * rbx + nny * rby + nnz * rbz
        const cosV = nnx * rnx + nny * rny + nnz * rnz
        const sin3v = 3 * sinV - 4 * sinV * sinV * sinV
        const cos3v = 4 * cosV * cosV * cosV - 3 * cosV

        zBuf[idx] = z
        nxBuf[idx] = nnx
        nyBuf[idx] = nny
        nzBuf[idx] = nnz
        phaseBuf[idx] = phase
        weaveBuf[idx] = sin3v * cos12t + cos3v * sin12t
      }
    }
  }

  // Pass 2: Screen-space crossing contact shadows + physical lighting + tone mapping
  const p1 = (tick * 0.0038) % 1
  const p2 = (p1 + 0.5) % 1
  const pulseWidth = 0.075
  const rampLen = KNOT_RAMP.length
  const rampMax = rampLen - 1
  const shadeMax = KNOT_SHADE_STEPS - 1

  for (let row = 0; row < rows; row++) {
    const rowOff = row * cols
    const upOff = row > 0 ? rowOff - cols : -1
    const dnOff = row < maxRow ? rowOff + cols : -1
    for (let col = 0; col < cols; col++) {
      const idx = rowOff + col
      const z = zBuf[idx]
      if (z < -900) continue

      let occ = 0
      if (col > 1 && zBuf[idx - 2] > z + 0.35) occ += Math.min(0.24, (zBuf[idx - 2] - z - 0.35) * 0.22)
      if (col < cols - 2 && zBuf[idx + 2] > z + 0.35) occ += Math.min(0.24, (zBuf[idx + 2] - z - 0.35) * 0.22)
      if (upOff >= 0 && zBuf[upOff + col] > z + 0.35) occ += Math.min(0.24, (zBuf[upOff + col] - z - 0.35) * 0.22)
      if (dnOff >= 0 && zBuf[dnOff + col] > z + 0.35) occ += Math.min(0.24, (zBuf[dnOff + col] - z - 0.35) * 0.22)
      const ao = occ > 0.58 ? 0.42 : 1 - occ

      const nx = nxBuf[idx]
      const ny = nyBuf[idx]
      const nz = nzBuf[idx]

      const ndl1 = nx * L1X + ny * L1Y + nz * L1Z
      const diffuse = ndl1 > 0 ? ndl1 : 0
      const ndh = nx * HX + ny * HY + nz * HZ
      const spec = ndh > 0 ? Math.pow(ndh, 22) : 0
      const ndl2 = nx * L2X + ny * L2Y + nz * L2Z
      const fresnelBase = 1 - (nz > 0 ? nz : 0)
      const rim = Math.pow(fresnelBase, 2.6) * Math.max(0, 0.35 + 0.65 * ndl2)
      const depth = Math.max(0, Math.min(1, (z + 3.2) / 6.4))

      const phase = phaseBuf[idx]
      let d1 = Math.abs(phase - p1)
      if (d1 > 0.5) d1 = 1 - d1
      let d2 = Math.abs(phase - p2)
      if (d2 > 0.5) d2 = 1 - d2
      const pulse1 = d1 < pulseWidth ? 0.5 + 0.5 * Math.cos((d1 / pulseWidth) * Math.PI) : 0
      const pulse2 = d2 < pulseWidth ? 0.72 * (0.5 + 0.5 * Math.cos((d2 / pulseWidth) * Math.PI)) : 0
      const pulse = pulse1 > pulse2 ? pulse1 : pulse2

      const base = (0.14 + 0.5 * diffuse + 0.045 * weaveBuf[idx]) * ao
      const raw = base + 0.48 * spec + 0.26 * rim + 0.16 * depth + 0.24 * pulse * (0.35 + 0.65 * depth)
      const mapped = raw / (0.68 + 0.42 * raw)
      const shade = mapped < 0 ? 0 : mapped > 1 ? 1 : mapped

      const gIdx = Math.min(rampMax, Math.floor(shade * rampLen))
      glyphIdxBuf[idx] = gIdx
      shadeLevelBuf[idx] = Math.min(shadeMax, Math.floor(shade * KNOT_SHADE_STEPS))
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

    let knotCols = 72
    let knotRows = 44
    function allocKnotBuffers(c, r) {
      const n = c * r
      return {
        zBuf: new Float32Array(n),
        nxBuf: new Float32Array(n),
        nyBuf: new Float32Array(n),
        nzBuf: new Float32Array(n),
        phaseBuf: new Float32Array(n),
        weaveBuf: new Float32Array(n),
        glyphIdxBuf: new Int8Array(n),
        shadeLevelBuf: new Uint8Array(n),
      }
    }
    let knotBufs = allocKnotBuffers(knotCols, knotRows)

    let palette = ["#a39e8d", "#85a3de", "#7fb0a7", "#e6c384"]
    let knotPalette = buildKnotPalette("#a39e8d", "#85a3de", "#7fb0a7", "#e6c384", "#dcd7ba")
    let accentColor = "#e6c384"
    let fontSpec = '400 8px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
    let knotFontBold = '600 8px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
    const size = { width: 0, height: 0, dpr: 1, knotCellW: 4.8, knotCellH: 4.8 * CELL_RATIO, cellW: 0, cellH: 0 }

    const atlasCanvas = typeof document !== "undefined" ? document.createElement("canvas") : null
    const atlasCtx = atlasCanvas ? atlasCanvas.getContext("2d") : null
    const atlasMeta = { spriteW: 0, spriteH: 0, ready: false }
    let atlasDirty = true

    const knotAtlasCanvas = typeof document !== "undefined" ? document.createElement("canvas") : null
    const knotAtlasCtx = knotAtlasCanvas ? knotAtlasCanvas.getContext("2d") : null
    const knotAtlasMeta = { spriteW: 0, spriteH: 0, ready: false }
    let knotAtlasDirty = true

    function syncMetrics() {
      const m = getKnotMetrics()
      if (m.cols !== knotCols || m.rows !== knotRows) {
        knotCols = m.cols
        knotRows = m.rows
        knotBufs = allocKnotBuffers(knotCols, knotRows)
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
      if (changed) {
        atlasDirty = true
        knotAtlasDirty = true
      }
      return changed
    }

    function rebuildKnotAtlas() {
      if (!knotAtlasCanvas || !knotAtlasCtx || !size.width || !size.height) {
        knotAtlasMeta.ready = false
        knotAtlasDirty = false
        return
      }
      const pad = 6
      const tileW = Math.ceil(size.knotCellW) + pad * 2
      const tileH = Math.ceil(size.knotCellH) + pad * 2
      const spriteW = Math.max(4, Math.round(tileW * size.dpr))
      const spriteH = Math.max(4, Math.round(tileH * size.dpr))
      const rampLen = KNOT_RAMP.length

      knotAtlasCanvas.width = rampLen * spriteW
      knotAtlasCanvas.height = KNOT_SHADE_STEPS * spriteH
      knotAtlasCtx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0)
      knotAtlasCtx.clearRect(0, 0, rampLen * tileW, KNOT_SHADE_STEPS * tileH)
      knotAtlasCtx.textAlign = "center"
      knotAtlasCtx.textBaseline = "middle"

      const halfTileW = tileW * 0.5
      const halfTileH = tileH * 0.5

      for (let shade = 0; shade < KNOT_SHADE_STEPS; shade++) {
        const isGlow = shade >= 13
        knotAtlasCtx.font = isGlow ? knotFontBold : fontSpec
        knotAtlasCtx.fillStyle = knotPalette[shade]
        if (isGlow) {
          knotAtlasCtx.shadowColor = accentColor
          knotAtlasCtx.shadowBlur = 3.5
        } else {
          knotAtlasCtx.shadowBlur = 0
        }
        const cy = shade * tileH + halfTileH
        for (let g = 0; g < rampLen; g++) {
          knotAtlasCtx.fillText(KNOT_RAMP[g], g * tileW + halfTileW, cy)
        }
      }
      knotAtlasCtx.shadowBlur = 0
      knotAtlasMeta.spriteW = spriteW
      knotAtlasMeta.spriteH = spriteH
      knotAtlasMeta.ready = true
      knotAtlasDirty = false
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
      const mutedStr = style.getPropertyValue("--muted-foreground").trim() || "#a39e8d"
      const blueStr = style.getPropertyValue("--terminal-blue").trim() || "#85a3de"
      const tealStr = style.getPropertyValue("--terminal-teal").trim() || "#7fb0a7"
      const fgStr = style.getPropertyValue("--foreground").trim() || "#dcd7ba"
      accentColor = style.getPropertyValue("--primary").trim() || "#e6c384"
      palette = [mutedStr, blueStr, tealStr, accentColor]
      knotPalette = buildKnotPalette(mutedStr, blueStr, tealStr, accentColor, fgStr)
      atlasDirty = true
      knotAtlasDirty = true
    }

    function drawFrame() {
      if (!size.width || !size.height) return
      const s = stateRef.current

      if (mode === "knot") {
        if (knotAtlasDirty) rebuildKnotAtlas()
        computeKnot(s.knotA, s.knotB, s.knotTick, knotCols, knotRows, knotBufs)
        const { glyphIdxBuf, shadeLevelBuf } = knotBufs

        if (knotAtlasMeta.ready && knotAtlasCanvas) {
          ctx.setTransform(1, 0, 0, 1, 0, 0)
          ctx.clearRect(0, 0, canvas.width, canvas.height)
          const { spriteW, spriteH } = knotAtlasMeta
          const halfSpriteW = spriteW * 0.5
          const halfSpriteH = spriteH * 0.5
          const stepX = size.knotCellW * size.dpr
          const stepY = size.knotCellH * size.dpr
          for (let row = 0; row < knotRows; row++) {
            const rowOff = row * knotCols
            const dy = Math.round((row + 0.5) * stepY - halfSpriteH)
            for (let col = 0; col < knotCols; col++) {
              const idx = rowOff + col
              const gIdx = glyphIdxBuf[idx]
              if (gIdx < 0) continue
              const shade = shadeLevelBuf[idx]
              const dx = Math.round((col + 0.5) * stepX - halfSpriteW)
              ctx.drawImage(
                knotAtlasCanvas,
                gIdx * spriteW,
                shade * spriteH,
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
        ctx.textAlign = "center"
        ctx.textBaseline = "middle"
        const cw = size.knotCellW
        const ch = size.knotCellH
        for (let row = 0; row < knotRows; row++) {
          const py = (row + 0.5) * ch
          const rowOff = row * knotCols
          for (let col = 0; col < knotCols; col++) {
            const idx = rowOff + col
            const gIdx = glyphIdxBuf[idx]
            if (gIdx < 0) continue
            const shade = shadeLevelBuf[idx]
            ctx.font = shade >= 13 ? knotFontBold : fontSpec
            ctx.fillStyle = knotPalette[shade] || accentColor
            ctx.fillText(KNOT_RAMP[gIdx], (col + 0.5) * cw, py)
          }
        }
        ctx.font = fontSpec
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
    const minAutoFrameMs = 15.5

    function step(now) {
      rafId = window.requestAnimationFrame(step)
      if (typeof document !== "undefined" && document.hidden) {
        lastDraw = now
        return
      }
      const s = stateRef.current
      if (!s.dragging && lastDraw !== null && now - lastDraw < minAutoFrameMs) return
      const dt = lastDraw === null ? 1 / 60 : Math.max(0, Math.min(0.05, (now - lastDraw) / 1000))
      lastDraw = now

      if (!s.dragging) {
        const damping = Math.pow(0.93, dt * 60)
        if (mode === "knot") {
          s.knotB += (0.5 + s.velKnotB) * dt
          s.knotA += (0.26 + s.velKnotA) * dt
          s.velKnotB *= damping
          s.velKnotA *= damping
          s.knotTick += dt * 42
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
