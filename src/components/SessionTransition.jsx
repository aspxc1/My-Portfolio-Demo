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

const windowRoutes = ["/", "/#projects", "/#activities", "/#about"]
const sectionIds = ["home", "projects", "activities", "about"]
const DESKTOP_BEAT_MS = 380

const SECTION_PATHS = {
  home: "~",
  projects: "~/projects",
  activities: "~/experience",
  about: "~/about",
}

const SECTION_HASH_ALIASES = {
  home: "home",
  projects: "projects",
  activities: "activities",
  experience: "activities",
  extracurriculars: "activities",
  about: "about",
}

const TOP_LEVEL_SECTION_PATHS = new Set(["~", "~/about", "~/projects", "~/experience", "~/activities"])

function getSectionFromLocation(location) {
  if (location?.pathname !== "/") return "home"
  const raw = (location.hash || "").slice(1)
  if (!raw) return "home"
  return Object.hasOwn(SECTION_HASH_ALIASES, raw) ? SECTION_HASH_ALIASES[raw] : "home"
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

function shouldBoot(location) {
  if (typeof window === "undefined") return false
  return location.pathname === "/" && (!location.hash || location.hash === "#home")
    && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
}

export default function SessionTransition({ children }) {
  const requested = useLocation()
  const navigate = useNavigate()
  const reducedMotion = useReducedMotion()
  const theme = useContext(TerminalTheme)
  const palette = useContext(PaletteControl)
  const workspace = useContext(WorkspaceControl)

  const [bootPhase, setBootPhase] = useState(() => (shouldBoot(requested) ? "booting" : "ready"))
  const [cairoClock, setCairoClock] = useState("")
  const [isMac, setIsMac] = useState(false)
  const [prefixArmed, setPrefixArmed] = useState(false)

  const prevLocationRef = useRef(requested)
  const syncedHashRef = useRef(null)
  const firstRender = useRef(true)
  const focusAfterStartup = useRef(false)
  const screenRef = useRef(null)
  const workspaceRef = useRef(null)
  const prefixTimer = useRef(0)

  const isBooting = bootPhase === "booting" && !reducedMotion
  const isDesktopBeat = bootPhase === "desktop" && !reducedMotion
  const isOpening = bootPhase === "opening" && !reducedMotion
  const surface = theme?.resolvedSurface || DEFAULT_THEME.surface
  const wallpaper = theme?.resolvedWallpaper || "none"
  const task = getSessionTask(requested)
  const splitMode = workspace?.splitMode || "dock"
  const splitRatio = workspace?.splitRatio ?? 0.62
  const zoomed = Boolean(workspace?.zoomed)
  const activePane = workspace?.activePane || "main"

  const effectiveCwd = requested.pathname === "/" && syncedHashRef.current === requested.hash
    ? (SECTION_PATHS[workspace?.activeSection] || task.path)
    : task.path

  const finishStartup = useCallback((shouldFocus = false, skipped = false) => {
    focusAfterStartup.current = shouldFocus
    setBootPhase(skipped ? "opening" : "desktop")
  }, [])

  useEffect(() => {
    if (bootPhase !== "desktop") return undefined
    const timer = window.setTimeout(() => setBootPhase("opening"), DESKTOP_BEAT_MS)
    const onSkipBeat = (event) => {
      if (event.type === "keydown" && (event.key !== "Escape" || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)) return
      if (event.type === "keydown") event.preventDefault()
      setBootPhase("opening")
    }
    document.addEventListener("keydown", onSkipBeat)
    window.addEventListener("pointerdown", onSkipBeat, { once: true })
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener("keydown", onSkipBeat)
      window.removeEventListener("pointerdown", onSkipBeat)
    }
  }, [bootPhase])

  useEffect(() => {
    if (bootPhase !== "opening") return undefined
    const timer = window.setTimeout(() => setBootPhase("ready"), 420)
    return () => window.clearTimeout(timer)
  }, [bootPhase])

  useEffect(() => {
    if (reducedMotion || requested.pathname !== "/" || (requested.hash && requested.hash !== "#home")) {
      setBootPhase("ready")
    }
  }, [reducedMotion, requested])

  useLayoutEffect(() => {
    if (isBooting || isDesktopBeat || !focusAfterStartup.current) return
    focusAfterStartup.current = false
    const target = screenRef.current?.querySelector("main")
    target?.setAttribute("tabindex", "-1")
    target?.focus({ preventScroll: true })
  }, [isBooting, isDesktopBeat])

  useEffect(() => {
    setIsMac(/mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent || ""))
    setCairoClock(formatCairoClock())
    const timer = window.setInterval(() => setCairoClock(formatCairoClock()), 30000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (requested.pathname !== "/") {
      syncedHashRef.current = null
      return
    }
    if (syncedHashRef.current !== requested.hash) {
      syncedHashRef.current = requested.hash
      workspace?.setActiveSection?.(getSectionFromLocation(requested))
    }
  }, [requested.pathname, requested.hash, workspace?.setActiveSection])

  const prevPathRef = useRef(requested.pathname)
  useEffect(() => {
    if (!workspace?.setShellCwd) return
    const currentShellCwd = workspace.shellCwd
    const pathChanged = prevPathRef.current !== requested.pathname
    prevPathRef.current = requested.pathname
    if (TOP_LEVEL_SECTION_PATHS.has(currentShellCwd) || pathChanged) {
      workspace.setShellCwd(effectiveCwd)
    }
  }, [effectiveCwd, requested.pathname])

  useEffect(() => {
    function disarmPrefix() {
      window.clearTimeout(prefixTimer.current)
      setPrefixArmed(false)
    }

    function onKeyDown(event) {
      if (isBooting || isDesktopBeat) return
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
  }, [palette, workspace, navigate, prefixArmed, activePane, isBooting, isDesktopBeat])

  useLayoutEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      prevLocationRef.current = requested
      return
    }
    const prev = prevLocationRef.current
    prevLocationRef.current = requested
    if (requested.pathname === prev.pathname && requested.hash === prev.hash) return

    if (screenRef.current) screenRef.current.scrollTop = 0
    scrollWindowTopInstant()
  }, [requested])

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
  const showBackdrop = surface !== "flat" || wallpaper !== "none"

  return (
    <div
      className={`session${isBooting ? " session--booting" : ""}${isDesktopBeat ? " session--desktop-beat" : ""}${isOpening ? " session--from-boot" : ""}`}
      data-theme={theme?.theme || DEFAULT_THEME.id}
      data-surface={surface}
      data-wallpaper={wallpaper}
    >
      {showBackdrop && !isBooting ? (
        <SessionBackdrop
          themeId={theme?.theme || DEFAULT_THEME.id}
          accentId={theme?.accent || DEFAULT_THEME.accents[0].id}
          wallpaperId={wallpaper}
        />
      ) : null}

      {isBooting ? (
        <div className="session__window session__window--boot">
          <TerminalStartup onComplete={finishStartup} />
        </div>
      ) : !isDesktopBeat ? (
        <div
          className={`session__window${isOpening ? " session__window--from-boot" : ""}`}
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget && event.animationName === "terminal-window-pop") {
              setBootPhase("ready")
            }
          }}
        >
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
                className={`session__screen${isSplit && activePane === "main" ? " session__pane--active" : ""}`}
                onPointerDown={() => workspace?.setActivePane("main")}
              >
                {children(requested)}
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

          <TerminalStatusBar location={requested} prefixArmed={prefixArmed} />
        </div>
      ) : null}

      {!isBooting && !isDesktopBeat && palette?.isOpen ? (
        <CommandPalette open onClose={palette.close} isMac={isMac} />
      ) : null}
    </div>
  )
}
