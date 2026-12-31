import { createContext, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { APPEARANCE_KEY, getTheme, normalizeAppearance, readAppearance } from "../lib/terminalTheme.js"

export const PlaybackHistory = createContext(null)
export const ProjectBrowsing = createContext(null)
export const TerminalTheme = createContext(null)
export const PaletteControl = createContext(null)
export const WorkspaceControl = createContext(null)

const VALID_SECTIONS = new Set(["home", "about", "projects", "activities"])
const LEGACY_SECTIONS = { experience: "activities", extracurriculars: "activities" }

function normalizeSectionId(rawId) {
  if (typeof rawId !== "string") return "home"
  if (Object.hasOwn(LEGACY_SECTIONS, rawId)) return LEGACY_SECTIONS[rawId]
  return VALID_SECTIONS.has(rawId) ? rawId : "home"
}

/** Lives across route changes, resets on refresh, and never leaks between SSR requests. */
export default function PortfolioSession({ children }) {
  const completedRuns = useRef(new Set())
  const browsing = useState({ view: "list", category: "all" })
  const [appearance, setAppearance] = useState(readAppearance)
  const [paletteOpen, setPaletteOpen] = useState(false)

  // Persistent tmux workspace & shell state (survives route changes!)
  const [splitMode, setSplitMode] = useState("dock") // "dock" | "vertical" | "horizontal"
  const [splitRatio, setSplitRatio] = useState(0.62)
  const [zoomed, setZoomed] = useState(false)
  const [activePane, setActivePane] = useState("main") // "main" | "shell"
  const [activeSection, setActiveSection] = useState("home")
  const [scrollRequest, setScrollRequest] = useState(null)
  const [shellEntries, setShellEntries] = useState([])
  const [shellHistory, setShellHistory] = useState([])
  const [shellCwd, setShellCwd] = useState("~")
  const [shellFocusTick, setShellFocusTick] = useState(0)
  const startedAt = useRef(Date.now())
  const scrollSeqRef = useRef(0)
  const consumedDeepCmdRef = useRef("")

  const theme = getTheme(appearance.theme)
  const resolvedSurface = appearance.surface === "auto" ? theme.surface : appearance.surface
  const resolvedWallpaper = (resolvedSurface === "hybrid" && appearance.theme !== "paper")
    ? appearance.wallpaper
    : "none"

  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.theme = appearance.theme
    root.dataset.accent = appearance.accent
    try {
      window.localStorage.setItem(APPEARANCE_KEY, JSON.stringify(appearance))
    } catch {
      // Appearance still works for this visit if storage is unavailable.
    }
  }, [appearance])

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      const root = document.documentElement
      const styles = getComputedStyle(root)
      const bg = styles.getPropertyValue("--background").trim()
      const border = styles.getPropertyValue("--border").trim()
      const fg = styles.getPropertyValue("--foreground").trim()
      const primary = styles.getPropertyValue("--primary").trim()
      if (bg) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bg)
      if (bg && border && fg && primary) {
        const iconLink = document.querySelector('link[rel="icon"][type="image/svg+xml"]')
        if (iconLink) {
          const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="1" y="1" width="30" height="30" rx="5" fill="${bg}" stroke="${border}" stroke-width="1.5"/><rect x="6.5" y="19.5" width="4.5" height="4.5" rx="0.8" fill="${primary}"/><path d="M22.5 7.5 14 24.5" fill="none" stroke="${fg}" stroke-width="3.2" stroke-linecap="round"/></svg>`
          iconLink.setAttribute("href", `data:image/svg+xml,${encodeURIComponent(svg)}`)
        }
      }
    })
    return () => window.cancelAnimationFrame(rafId)
  }, [appearance.theme, appearance.accent])

  const appearanceContext = useMemo(() => ({
    ...appearance,
    accents: theme.accents,
    defaultSurface: theme.surface,
    resolvedSurface,
    resolvedWallpaper,
    setTheme: (nextTheme) => setAppearance((previous) => normalizeAppearance({ ...previous, theme: nextTheme })),
    setAccent: (accent) => setAppearance((previous) => normalizeAppearance({ ...previous, accent })),
    setSurface: (surface) => setAppearance((previous) => normalizeAppearance({ ...previous, surface })),
    setWallpaper: (wallpaper) => setAppearance((previous) => normalizeAppearance({ ...previous, wallpaper })),
    setAudio: (audio) => setAppearance((previous) => normalizeAppearance({ ...previous, audio })),
    toggleAudio: () => setAppearance((previous) => normalizeAppearance({ ...previous, audio: !previous.audio })),
  }), [appearance, theme, resolvedSurface, resolvedWallpaper])

  const openPalette = useCallback(() => setPaletteOpen(true), [])
  const closePalette = useCallback(() => setPaletteOpen(false), [])
  const togglePalette = useCallback(() => setPaletteOpen((value) => !value), [])

  const paletteContext = useMemo(() => ({
    isOpen: paletteOpen,
    open: openPalette,
    close: closePalette,
    toggle: togglePalette,
  }), [paletteOpen, openPalette, closePalette, togglePalette])

  const toggleSplit = useCallback((preferred) => {
    setZoomed(false)
    setSplitMode((current) => {
      if (preferred && preferred !== "toggle") return preferred
      return current === "dock" ? "vertical" : "dock"
    })
  }, [])

  const toggleZoom = useCallback(() => {
    setZoomed((z) => !z)
  }, [])

  const requestSectionScroll = useCallback((rawId) => {
    const id = normalizeSectionId(rawId)
    setActiveSection(id)
    scrollSeqRef.current += 1
    setScrollRequest({ id, seq: scrollSeqRef.current })
  }, [])

  const focusShell = useCallback(() => {
    setActivePane("shell")
    setShellFocusTick((t) => t + 1)
  }, [])

  const workspaceContext = useMemo(() => ({
    splitMode,
    setSplitMode,
    toggleSplit,
    splitRatio,
    setSplitRatio,
    zoomed,
    setZoomed,
    toggleZoom,
    activePane,
    setActivePane,
    activeSection,
    setActiveSection,
    scrollRequest,
    requestSectionScroll,
    consumedDeepCmdRef,
    shellEntries,
    setShellEntries,
    shellHistory,
    setShellHistory,
    shellCwd,
    setShellCwd,
    shellFocusTick,
    focusShell,
    startedAt: startedAt.current,
  }), [
    splitMode,
    toggleSplit,
    splitRatio,
    zoomed,
    toggleZoom,
    activePane,
    activeSection,
    scrollRequest,
    requestSectionScroll,
    shellEntries,
    shellHistory,
    shellCwd,
    shellFocusTick,
    focusShell,
  ])

  return (
    <TerminalTheme value={appearanceContext}>
      <PaletteControl value={paletteContext}>
        <WorkspaceControl value={workspaceContext}>
          <PlaybackHistory value={completedRuns.current}>
            <ProjectBrowsing value={browsing}>{children}</ProjectBrowsing>
          </PlaybackHistory>
        </WorkspaceControl>
      </PaletteControl>
    </TerminalTheme>
  )
}
