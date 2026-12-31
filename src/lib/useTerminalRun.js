import { useContext, useEffect, useRef, useState } from "react"
import useReducedMotion from "./useReducedMotion.js"
import { WorkspaceControl } from "../components/PortfolioSession.jsx"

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

/** Immediate non-blocking command state; preserves ref/inView tracking for ambient visuals. */
export default function useTerminalRun(command = "", { triggerOnView = false } = {}) {
  const workspace = useContext(WorkspaceControl)
  const splitMode = workspace?.splitMode || "dock"
  const ref = useRef(null)
  const reducedMotion = useReducedMotion()
  const [desktopQuery, setDesktopQuery] = useState(getInitialDesktopMatch)
  const [inView, setInView] = useState(!triggerOnView)
  const [pageVisible, setPageVisible] = useState(true)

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
  }, [triggerOnView, splitMode, desktopQuery])

  const steps = Math.max(1, command.length)
  return {
    ref,
    inView: inView && pageVisible && !reducedMotion,
    reducedMotion,
    finished: true,
    stage: "output",
    style: {
      "--command-width": `${command.length}ch`,
      "--command-steps": steps,
      "--type-duration": "1ms",
      "--type-timing": `steps(${steps}, end)`,
    },
  }
}
