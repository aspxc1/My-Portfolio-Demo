import { useContext, useEffect, useRef, useState } from "react"
import useReducedMotion from "./useReducedMotion.js"
import { PlaybackHistory, WorkspaceControl } from "../components/PortfolioSession.jsx"
import { getRunTiming } from "./terminalPlayback.js"

function getInitialDesktopMatch() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false
  return Boolean(window.matchMedia("(min-width: 960px)").matches)
}

function findScrollContainer(element, splitMode, isDesktop) {
  if (!element) return null
  const screen = element.closest?.(".session__screen")
  if (!screen) return null
  if (isDesktop || splitMode !== "dock") return screen
  if (typeof window === "undefined") return null
  const overflowY = window.getComputedStyle(screen).overflowY
  return overflowY === "auto" || overflowY === "scroll" ? screen : null
}

/** Triggers typing/reveal either immediately on mount or sequentially once enabled and genuinely in view. */
export default function useTerminalRun(
  command,
  { enabled = true, immediate = false, visitKey = command, triggerOnView = false } = {},
) {
  const history = useContext(PlaybackHistory)
  const workspace = useContext(WorkspaceControl)
  const splitMode = workspace?.splitMode || "dock"
  const [replay] = useState(() => history?.has(visitKey) || false)
  const ref = useRef(null)
  const completedCommand = useRef(null)
  const hasStartedRef = useRef(false)
  const reducedMotion = useReducedMotion()
  const [desktopQuery, setDesktopQuery] = useState(getInitialDesktopMatch)
  const [stage, setStage] = useState("waiting")
  const [inView, setInView] = useState(!triggerOnView)
  const [pageVisible, setPageVisible] = useState(true)
  const { start, type: duration, submit } = getRunTiming(command, replay)

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined
    const mq = window.matchMedia("(min-width: 960px)")
    setDesktopQuery(mq.matches)
    const onChange = (event) => setDesktopQuery(event.matches)
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", onChange)
      return () => mq.removeEventListener("change", onChange)
    }
    mq.addListener?.(onChange)
    return () => mq.removeListener?.(onChange)
  }, [])

  useEffect(() => {
    if (!enabled) {
      completedCommand.current = null
      hasStartedRef.current = false
      setStage("waiting")
      return undefined
    }
    if (reducedMotion || immediate || completedCommand.current === command) {
      completedCommand.current = command
      hasStartedRef.current = true
      setStage("output")
      return undefined
    }
    if (triggerOnView && !inView && !hasStartedRef.current) {
      setStage("waiting")
      return undefined
    }
    hasStartedRef.current = true
    const startTimer = window.setTimeout(() => setStage("typing"), start)
    const outputTimer = window.setTimeout(
      () => {
        completedCommand.current = command
        if (ref.current?.isConnected && !ref.current.closest("[inert]")) history?.add(visitKey)
        setStage("output")
      },
      start + duration + submit,
    )
    return () => {
      window.clearTimeout(startTimer)
      window.clearTimeout(outputTimer)
    }
  }, [command, enabled, immediate, reducedMotion, triggerOnView, inView, start, duration, submit, history, visitKey])

  useEffect(() => {
    const updateVisibility = () => setPageVisible(document.visibilityState !== "hidden")
    updateVisibility()
    document.addEventListener("visibilitychange", updateVisibility)
    if (typeof IntersectionObserver === "undefined" || !ref.current) {
      if (!triggerOnView) setInView(true)
      return () => document.removeEventListener("visibilitychange", updateVisibility)
    }
    const root = findScrollContainer(ref.current, splitMode, desktopQuery)
    const observer = new IntersectionObserver(
      (entries) => {
        const last = entries[entries.length - 1]
        setInView(Boolean(last?.isIntersecting))
      },
      { root, rootMargin: "0px 0px -10% 0px", threshold: 0.01 },
    )
    observer.observe(ref.current)
    return () => {
      observer.disconnect()
      document.removeEventListener("visibilitychange", updateVisibility)
    }
  }, [triggerOnView, splitMode, desktopQuery, enabled])

  const finished = enabled && (immediate || reducedMotion || stage === "output")
  const steps = Math.max(1, command.length)
  return {
    ref,
    inView: inView && pageVisible && !reducedMotion,
    reducedMotion,
    finished,
    stage: !enabled ? "queued" : finished ? "output" : stage,
    style: {
      "--command-width": `${command.length}ch`,
      "--command-steps": steps,
      "--type-duration": `${Math.max(1, duration)}ms`,
      "--type-timing": `steps(${steps}, end)`,
    },
  }
}
