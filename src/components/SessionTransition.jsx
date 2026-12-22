import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react"
import { useLocation, useNavigate } from "react-router"
import { profile } from "../content/site.js"
import { scrollWindowTopInstant } from "../lib/scrollInstant.js"
import { DEFAULT_THEME, getSessionTask } from "../lib/terminalTheme.js"
import useReducedMotion from "../lib/useReducedMotion.js"
import { PaletteControl, TerminalTheme, WorkspaceControl } from "./PortfolioSession.jsx"
import CommandPalette from "./CommandPalette.jsx"
import SessionBackdrop from "./SessionBackdrop.jsx"
import TerminalShell from "./TerminalShell.jsx"
import TerminalStartup from "./TerminalStartup.jsx"
import TerminalStatusBar from "./TerminalStatusBar.jsx"
import "./SessionTransition.css"

const address = (location) => `${location.pathname}${location.hash}`
const windowRoutes = ["/", "/#about", "/#projects", "/#activities"]
const sectionIds = ["home", "about", "projects", "activities"]

const ENTRANCE_STORAGE_KEY = "portfolio-entrance-played"
const REVEAL_BEAT_MS = 380
const CAMERA_ZOOM_FALLBACK_MS = 1560

const SECTION_PATHS = {
  home: "~",
  about: "~/about",
  projects: "~/projects",
  activities: "~/experience",
}

const SECTION_HASH_ALIASES = {
  home: "home",
  about: "about",
  projects: "projects",
  activities: "activities",
  experience: "activities",
  extracurriculars: "activities",
}

const TOP_LEVEL_SECTION_PATHS = new Set(["~", "~/about", "~/projects", "~/experience", "~/activities"])
const IGNORED_SKIP_KEYS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "NumLock", "ScrollLock"])

function getSessionStorageSafe() {
  if (typeof window === "undefined") return undefined
  try {
    if (window.sessionStorage) return window.sessionStorage
  } catch {
    return undefined
  }
  try {
    return typeof sessionStorage !== "undefined" ? sessionStorage : undefined
  } catch {
    return undefined
  }
}

function hasPlayedEntrance() {
  const storage = getSessionStorageSafe()
  if (!storage) return false
  try {
    return storage.getItem(ENTRANCE_STORAGE_KEY) === "1"
  } catch {
    return false
  }
}

function markEntrancePlayed() {
  const storage = getSessionStorageSafe()
  if (!storage) return
  try {
    storage.setItem(ENTRANCE_STORAGE_KEY, "1")
  } catch {
    // Storage may be blocked in private browsing contexts.
  }
}

function isDesktopViewport() {
  if (typeof window === "undefined") return false
  return typeof window.innerWidth === "number" ? window.innerWidth >= 960 : true
}

function shouldPlayEntrance(location) {
  if (typeof window === "undefined") return false
  if (hasPlayedEntrance()) return false
  const isHome = location.pathname === "/" && (!location.hash || location.hash === "#home")
  if (!isHome) return false
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return false
  return isDesktopViewport()
}

function getSectionFromLocation(location) {
  if (location?.pathname !== "/") return "home"
  const raw = (location.hash || "").slice(1)
  if (!raw) return "home"
  return Object.hasOwn(SECTION_HASH_ALIASES, raw) ? SECTION_HASH_ALIASES[raw] : "home"
}

function computeCameraZoomScale(monitorEl, screenEl) {
  if (typeof window === "undefined" || !monitorEl || !screenEl) return 1.45
  const vw = window.innerWidth || 0
  const vh = window.innerHeight || 0
  const monitorRect = monitorEl.getBoundingClientRect()
  const screenRect = screenEl.getBoundingClientRect()
  if (!vw || !vh || screenRect.width <= 0 || screenRect.height <= 0) return 1.45

  const originX = monitorRect.left + monitorRect.width * 0.5
  const originY = monitorRect.top + monitorRect.height * 0.43
  const leftDist = Math.max(1, originX - screenRect.left)
  const rightDist = Math.max(1, screenRect.right - originX)
  const topDist = Math.max(1, originY - screenRect.top)
  const bottomDist = Math.max(1, screenRect.bottom - originY)

  const scale = Math.max(
    vw / screenRect.width,
    vh / screenRect.height,
    originX / leftDist,
    (vw - originX) / rightDist,
    originY / topDist,
    (vh - originY) / bottomDist,
  ) * 1.01

  return Number.isFinite(scale) && scale > 1 ? Number(scale.toFixed(4)) : 1.45
}

function formatCairoClock() {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Cairo",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZoneName: "short",
    }).formatToParts(new Date())
    const hh = parts.find((p) => p.type === "hour")?.value || ""
    const mm = parts.find((p) => p.type === "minute")?.value || ""
    const tz = parts.find((p) => p.type === "timeZoneName")?.value || ""
    return hh && mm ? `${hh}:${mm}${tz ? ` ${tz}` : ""}` : ""
  } catch {
    return ""
  }
}

/**
 * Single terminal workspace combining:
 * - Physical desk monitor entrance & 1500ms camera push-in / pull-back zoom
 * - Calm atmospheric void backdrop + CRT / paper surface modes
 * - Persistent tmux split panes (Ctrl+B % vertical, Ctrl+B " horizontal, Ctrl+B z zoom, Ctrl+B x close)
 */
export default function SessionTransition({ children }) {
  const requested = useLocation()
  const navigate = useNavigate()
  const reducedMotion = useReducedMotion()
  const theme = useContext(TerminalTheme)
  const palette = useContext(PaletteControl)
  const workspace = useContext(WorkspaceControl)

  const [bootPhase, setBootPhase] = useState(() => (shouldPlayEntrance(requested) ? "booting" : "ready"))
  const [deskCamera, setDeskCamera] = useState("in") // "in" | "pulling-out" | "out" | "pushing-in"
  const [cameraScale, setCameraScale] = useState(1.45)
  const [desktopViewport, setDesktopViewport] = useState(() => isDesktopViewport())
  const [displayed, setDisplayed] = useState(requested)
  const [phase, setPhase] = useState("idle")
  const [cairoClock, setCairoClock] = useState("")
  const [isMac, setIsMac] = useState(false)
  const [prefixArmed, setPrefixArmed] = useState(false)

  const displayedRef = useRef(displayed)
  displayedRef.current = displayed
  const prevDisplayedRef = useRef(displayed)
  const syncedHashRef = useRef(null)
  const firstRender = useRef(true)
  const focusAfterStartup = useRef(false)
  const screenRef = useRef(null)
  const workspaceRef = useRef(null)
  const monitorRef = useRef(null)
  const monitorScreenRef = useRef(null)
  const prefixTimer = useRef(0)

  const deskZoomedOut = Boolean(workspace?.deskZoomedOut)
  const isEntranceActive = !reducedMotion && bootPhase !== "ready"
  const isBooting = bootPhase === "booting" && !reducedMotion
  const isRevealing = bootPhase === "revealing" && !reducedMotion
  const isEntranceZooming = bootPhase === "zooming" && !reducedMotion
  const isDeskOut = bootPhase === "ready" && desktopViewport && (deskZoomedOut || deskCamera === "pulling-out" || deskCamera === "out") && deskCamera !== "pushing-in"
  const isDeskPushingIn = bootPhase === "ready" && desktopViewport && !reducedMotion && deskCamera === "pushing-in"
  const isZooming = isEntranceZooming || isDeskPushingIn
  const isDesk = isBooting || isRevealing || isDeskOut

  const surface = theme?.resolvedSurface || DEFAULT_THEME.surface
  const task = getSessionTask(displayed)
  const splitMode = workspace?.splitMode || "dock"
  const splitRatio = workspace?.splitRatio ?? 0.62
  const zoomed = Boolean(workspace?.zoomed)
  const activePane = workspace?.activePane || "main"

  const effectiveCwd = displayed.pathname === "/" && syncedHashRef.current === displayed.hash
    ? (SECTION_PATHS[workspace?.activeSection] || task.path)
    : task.path

  const finishStartup = useCallback((shouldFocus = false, skipped = false) => {
    markEntrancePlayed()
    focusAfterStartup.current = shouldFocus
    setBootPhase(skipped ? "ready" : "revealing")
  }, [])

  // Track desktop (>= 960px) viewport changes so mobile keeps deskZoomedOut inert.
  useEffect(() => {
    if (typeof window === "undefined") return undefined
    setDesktopViewport(isDesktopViewport())
    const mq = window.matchMedia?.("(min-width: 960px)")
    if (!mq?.addEventListener) return undefined
    const onChange = () => setDesktopViewport(isDesktopViewport())
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [])

  // Persist first-visit entrance flag outside render / StrictMode useState initializer.
  useEffect(() => {
    if (bootPhase !== "ready") {
      markEntrancePlayed()
    }
  }, [bootPhase])

  // Revealing -> zooming transition after short desk reveal beat.
  useEffect(() => {
    if (bootPhase !== "revealing" || reducedMotion) return undefined
    const timer = window.setTimeout(() => {
      const nextScale = computeCameraZoomScale(monitorRef.current, monitorScreenRef.current)
      setCameraScale(nextScale)
      setBootPhase("zooming")
    }, REVEAL_BEAT_MS)
    return () => window.clearTimeout(timer)
  }, [bootPhase, reducedMotion])

  // Fallback completion timer if transitionend does not fire during entrance zooming.
  useEffect(() => {
    if (bootPhase !== "zooming" || reducedMotion) return undefined
    const timer = window.setTimeout(() => setBootPhase("ready"), CAMERA_ZOOM_FALLBACK_MS)
    return () => window.clearTimeout(timer)
  }, [bootPhase, reducedMotion])

  // Any-key skip listener scoped strictly to entrance phases (never in ready or deskZoomedOut).
  useEffect(() => {
    if (!isEntranceActive) return undefined
    const onKeyDown = (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
      if (IGNORED_SKIP_KEYS.has(event.key)) return
      event.preventDefault()
      markEntrancePlayed()
      focusAfterStartup.current = true
      setBootPhase("ready")
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [isEntranceActive])

  // Coordinate deskZoomedOut (zoom out / zoom in) state transitions on desktop.
  useEffect(() => {
    if (bootPhase !== "ready") return
    if (!desktopViewport || reducedMotion) {
      setDeskCamera(deskZoomedOut ? "out" : "in")
      return
    }
    if (deskZoomedOut) {
      setDeskCamera((current) => {
        if (current === "in") return "pulling-out"
        if (current === "pushing-in") return "out"
        return current
      })
    } else {
      setDeskCamera((current) => {
        if (current === "out" || current === "pulling-out") return "pushing-in"
        return current
      })
    }
  }, [bootPhase, deskZoomedOut, desktopViewport, reducedMotion])

  // Synchronously seed scale(cameraScale) before first paint when pulling out from 1:1 ready.
  useLayoutEffect(() => {
    if (deskCamera !== "pulling-out" || !desktopViewport || reducedMotion) return
    const monitorEl = monitorRef.current
    const screenEl = monitorScreenRef.current
    if (!monitorEl || !screenEl) return

    monitorEl.style.transition = "none"
    monitorEl.style.transform = "scale(1)"
    const nextScale = computeCameraZoomScale(monitorEl, screenEl)
    setCameraScale(nextScale)
    monitorEl.style.transform = `scale(${nextScale})`
    // Flush starting transform before restoring CSS transition to scale(1).
    void monitorEl.offsetWidth
    monitorEl.style.transition = ""
    monitorEl.style.transform = ""
  }, [deskCamera, desktopViewport, reducedMotion])

  // Recompute zoom target scale before pushing back in from desk view.
  useLayoutEffect(() => {
    if (deskCamera !== "pushing-in" || !desktopViewport || reducedMotion) return
    const monitorEl = monitorRef.current
    const screenEl = monitorScreenRef.current
    if (!monitorEl || !screenEl) return
    const nextScale = computeCameraZoomScale(monitorEl, screenEl)
    setCameraScale(nextScale)
  }, [deskCamera, desktopViewport, reducedMotion])

  // Fallback completion timers for desk zoom out / zoom in transitions.
  useEffect(() => {
    if (deskCamera !== "pulling-out" && deskCamera !== "pushing-in") return undefined
    const target = deskCamera === "pulling-out" ? "out" : "in"
    const timer = window.setTimeout(() => setDeskCamera(target), CAMERA_ZOOM_FALLBACK_MS)
    return () => window.clearTimeout(timer)
  }, [deskCamera])

  useEffect(() => {
    setIsMac(/mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent || ""))
    setCairoClock(formatCairoClock())
    const timer = window.setInterval(() => setCairoClock(formatCairoClock()), 30000)
    return () => window.clearInterval(timer)
  }, [])

  // Sync workspace.activeSection when `/` hash changes (initial mount or hash navigation).
  useEffect(() => {
    if (displayed.pathname !== "/") {
      syncedHashRef.current = null
      return
    }
    if (syncedHashRef.current !== displayed.hash) {
      syncedHashRef.current = displayed.hash
      workspace?.setActiveSection?.(getSectionFromLocation(displayed))
    }
  }, [displayed.pathname, displayed.hash, workspace?.setActiveSection])

  // Keep workspace.shellCwd synced with topbar CWD across top-level sections and route changes,
  // preserving deeper `cd` paths (e.g. `~/.config`) during passive scroll.
  const prevPathRef = useRef(displayed.pathname)
  useEffect(() => {
    if (!workspace?.setShellCwd) return
    const currentShellCwd = workspace.shellCwd
    const pathChanged = prevPathRef.current !== displayed.pathname
    prevPathRef.current = displayed.pathname
    if (TOP_LEVEL_SECTION_PATHS.has(currentShellCwd) || pathChanged) {
      workspace.setShellCwd(effectiveCwd)
    }
  }, [effectiveCwd, displayed.pathname])

  // Global keyboard shortcuts: Ctrl+K / ⌘K palette, Ctrl+B tmux prefix.
  useEffect(() => {
    function disarmPrefix() {
      window.clearTimeout(prefixTimer.current)
      setPrefixArmed(false)
    }

    function onKeyDown(event) {
      if (isEntranceActive) return
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        disarmPrefix()
        palette?.toggle()
        return
      }

      if (event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === "b") {
        event.preventDefault()
        setPrefixArmed(true)
        window.clearTimeout(prefixTimer.current)
        prefixTimer.current = window.setTimeout(() => setPrefixArmed(false), 1600)
        return
      }

      if (prefixArmed) {
        if (event.key === "%") {
          event.preventDefault()
          workspace?.toggleSplit("vertical")
          workspace?.focusShell()
          disarmPrefix()
          return
        }
        if (event.key === '"') {
          event.preventDefault()
          workspace?.toggleSplit("horizontal")
          workspace?.focusShell()
          disarmPrefix()
          return
        }
        if (event.key.toLowerCase() === "z") {
          event.preventDefault()
          workspace?.toggleZoom()
          disarmPrefix()
          return
        }
        if (event.key.toLowerCase() === "x") {
          event.preventDefault()
          workspace?.toggleSplit("dock")
          workspace?.setActivePane("main")
          disarmPrefix()
          return
        }
        if (event.key.toLowerCase() === "o") {
          event.preventDefault()
          if (activePane === "main") workspace?.focusShell()
          else workspace?.setActivePane("main")
          disarmPrefix()
          return
        }
        if (/^[0-3]$/.test(event.key)) {
          event.preventDefault()
          const idx = Number(event.key)
          workspace?.requestSectionScroll?.(sectionIds[idx])
          navigate(windowRoutes[idx])
          disarmPrefix()
          return
        }
        disarmPrefix()
      }
    }

    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("keydown", onKeyDown)
      window.clearTimeout(prefixTimer.current)
    }
  }, [palette, workspace, navigate, prefixArmed, activePane, isEntranceActive])

  useEffect(() => {
    if (reducedMotion || !desktopViewport || requested.pathname !== "/" || (requested.hash && requested.hash !== "#home")) {
      setBootPhase("ready")
    }
  }, [reducedMotion, desktopViewport, requested])

  useLayoutEffect(() => {
    if (isEntranceActive || !focusAfterStartup.current) return
    focusAfterStartup.current = false
    const target = screenRef.current?.querySelector("main")
    target?.setAttribute("tabindex", "-1")
    target?.focus({ preventScroll: true })
  }, [isEntranceActive])

  useEffect(() => {
    const isSamePageHomeHash = requested.pathname === "/" && displayedRef.current.pathname === "/"
    if (address(requested) === address(displayedRef.current) || reducedMotion || isSamePageHomeHash) {
      setDisplayed(requested)
      setPhase("idle")
      return
    }

    setPhase("leaving")
    const timer = window.setTimeout(() => {
      setDisplayed(requested)
      setPhase("entering")
    }, 140)
    return () => window.clearTimeout(timer)
  }, [requested, reducedMotion])

  useEffect(() => {
    if (phase !== "entering") return undefined
    const fallback = window.setTimeout(() => setPhase("idle"), 340)
    return () => window.clearTimeout(fallback)
  }, [phase])

  useLayoutEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      prevDisplayedRef.current = displayed
      return
    }
    const prev = prevDisplayedRef.current
    prevDisplayedRef.current = displayed

    // Same-page hash navigation on `/` must not reset scrollTop or steal focus.
    if (displayed.pathname === "/" && prev.pathname === "/") {
      return
    }

    // Cross-route arrival at `/#section` (e.g. `/projects/foo` -> `/#projects`):
    // allow HomePage to scroll directly to `#section` without scrollTop=0 or focus theft.
    if (displayed.pathname === "/" && displayed.hash && displayed.hash !== "#home") {
      return
    }

    if (screenRef.current) screenRef.current.scrollTop = 0
    scrollWindowTopInstant()
    const heading = screenRef.current?.querySelector("h1, h2")
    const target = heading && getComputedStyle(heading).visibility !== "hidden"
      ? heading
      : screenRef.current?.querySelector("main")
    if (target) {
      target.setAttribute("tabindex", "-1")
      target.focus({ preventScroll: true })
    }
  }, [displayed])

  function onMonitorTransitionEnd(event) {
    if (event.target !== monitorRef.current || event.propertyName !== "transform") return
    if (bootPhase === "zooming") {
      setBootPhase("ready")
    } else if (deskCamera === "pulling-out") {
      setDeskCamera("out")
    } else if (deskCamera === "pushing-in") {
      setDeskCamera("in")
    }
  }

  function onDividerPointerDown(event) {
    const workspaceEl = workspaceRef.current
    if (!workspaceEl || !workspace?.setSplitRatio) return
    event.preventDefault()
    const rect = workspaceEl.getBoundingClientRect()
    const isVertical = splitMode === "vertical"
    let latestRatio = splitRatio
    let rafId = 0

    function applyRatio() {
      rafId = 0
      workspaceEl.style.setProperty("--split-primary", `${(latestRatio * 100).toFixed(2)}%`)
    }

    function onMove(moveEvent) {
      const next = isVertical
        ? (moveEvent.clientX - rect.left) / rect.width
        : (moveEvent.clientY - rect.top) / rect.height
      latestRatio = Math.max(0.28, Math.min(0.76, next))
      if (!rafId) rafId = window.requestAnimationFrame(applyRatio)
    }

    function onUp() {
      if (rafId) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
      applyRatio()
      workspace.setSplitRatio(latestRatio)
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
      window.removeEventListener("pointercancel", onUp)
    }

    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    window.addEventListener("pointercancel", onUp)
  }

  function onDividerKeyDown(event) {
    if (!workspace?.setSplitRatio) return
    const delta = splitMode === "vertical"
      ? (event.key === "ArrowLeft" ? -0.04 : event.key === "ArrowRight" ? 0.04 : 0)
      : (event.key === "ArrowUp" ? -0.04 : event.key === "ArrowDown" ? 0.04 : 0)
    if (!delta) return
    event.preventDefault()
    workspace.setSplitRatio((r) => Math.max(0.28, Math.min(0.76, r + delta)))
  }

  const isSplit = splitMode !== "dock"
  const splitStyle = isSplit ? { "--split-primary": `${(splitRatio * 100).toFixed(2)}%` } : undefined
  const hideMain = zoomed && isSplit && activePane === "shell"
  const hideSplitShell = !isSplit || (zoomed && activePane === "main")

  const sessionClasses = isBooting
    ? "session session--booting"
    : [
        "session",
        isRevealing && "session--revealing",
        isDesk && "session--desk",
        isZooming && "session--zooming",
      ].filter(Boolean).join(" ")

  const cameraPhase = isBooting
    ? "booting"
    : isRevealing
      ? "revealing"
      : isZooming
        ? "zooming"
        : isDesk
          ? "desk"
          : "ready"

  const sessionStyle = (isDesk || isZooming)
    ? { "--camera-zoom-scale": String(cameraScale) }
    : undefined

  return (
    <div
      className={sessionClasses}
      data-theme={theme?.theme || DEFAULT_THEME.id}
      data-surface={surface}
      data-camera={cameraPhase}
      style={sessionStyle}
    >
      <div
        ref={monitorRef}
        className="monitor"
        onTransitionEnd={onMonitorTransitionEnd}
      >
        <div className="monitor__bezel">
          <div ref={monitorScreenRef} className="monitor__screen">
            {isBooting ? (
              <TerminalStartup onComplete={finishStartup} />
            ) : (
              <>
                {surface !== "flat" ? (
                  <SessionBackdrop
                    themeId={theme?.theme || DEFAULT_THEME.id}
                    accentId={theme?.accent || DEFAULT_THEME.accents[0].id}
                  />
                ) : null}
                <div className="session__window">
                  <header className="session__topbar" aria-label="Terminal session bar">
                    <div className="session__topbar-left">
                      <span className="session__topbar-host">{`${profile.handle}@portfolio`}</span>
                      <span aria-hidden="true" className="session__topbar-sep">/</span>
                      <span className="session__topbar-cwd">{effectiveCwd}</span>
                    </div>

                    <div className="session__topbar-right">
                      {cairoClock ? (
                        <span className="session__topbar-clock" title="Cairo, Egypt local time">
                          {`CAI ${cairoClock}`}
                        </span>
                      ) : null}

                      <button
                        type="button"
                        className="session__topbar-btn"
                        aria-pressed={isSplit}
                        onClick={() => {
                          const next = splitMode === "dock" ? "vertical" : splitMode === "vertical" ? "horizontal" : "dock"
                          workspace?.toggleSplit(next)
                          if (next !== "dock") workspace?.focusShell()
                        }}
                        title='Cycle tmux split pane (Ctrl+B % vertical, Ctrl+B " horizontal)'
                      >
                        <span>{splitMode === "dock" ? "split" : splitMode === "vertical" ? "split:v" : "split:h"}</span>
                      </button>

                      {palette ? (
                        <button
                          type="button"
                          className="session__topbar-btn session__topbar-palette"
                          onClick={palette.open}
                          aria-label="Open fuzzy command palette"
                        >
                          <span>fzf</span>
                          <kbd className="tui-kbd">{isMac ? "⌘K" : "Ctrl+K"}</kbd>
                        </button>
                      ) : null}
                    </div>
                  </header>

                  <div
                    ref={workspaceRef}
                    className={`session__workspace session__workspace--${splitMode}${zoomed ? " session__workspace--zoomed" : ""}`}
                    style={splitStyle}
                  >
                    {!hideMain ? (
                      <div
                        ref={screenRef}
                        className={`session__screen session__screen--${phase}${isSplit && activePane === "main" ? " session__pane--active" : ""}`}
                        inert={phase === "leaving"}
                        onPointerDown={() => workspace?.setActivePane("main")}
                        onAnimationEnd={(event) => {
                          if (event.target === event.currentTarget && phase === "entering") setPhase("idle")
                        }}
                      >
                        {children(displayed)}
                      </div>
                    ) : null}

                    {isSplit && !zoomed ? (
                      <div
                        role="separator"
                        tabIndex={0}
                        aria-orientation={splitMode === "vertical" ? "vertical" : "horizontal"}
                        aria-label="Resize tmux panes"
                        aria-valuenow={Math.round(splitRatio * 100)}
                        aria-valuemin={28}
                        aria-valuemax={76}
                        className="session__divider"
                        onPointerDown={onDividerPointerDown}
                        onKeyDown={onDividerKeyDown}
                      />
                    ) : null}

                    {!hideSplitShell ? (
                      <TerminalShell
                        path={workspace?.shellCwd || effectiveCwd}
                        mode={splitMode}
                        active={isSplit && activePane === "shell"}
                        zoomed={zoomed}
                        onActivate={() => workspace?.setActivePane("shell")}
                      />
                    ) : null}
                  </div>

                  <TerminalStatusBar location={displayed} prefixArmed={prefixArmed} />
                </div>
              </>
            )}
          </div>
          <span
            aria-hidden="true"
            className={`monitor__led${isBooting ? " monitor__led--boot" : ""}`}
          />
        </div>
        <div aria-hidden="true" className="monitor__stand">
          <div className="monitor__neck" />
          <div className="monitor__foot" />
        </div>
      </div>

      {!isEntranceActive && palette?.isOpen ? (
        <CommandPalette open onClose={palette.close} isMac={isMac} />
      ) : null}
    </div>
  )
}
