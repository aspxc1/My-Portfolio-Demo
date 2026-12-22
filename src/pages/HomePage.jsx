import { useCallback, useContext, useEffect, useRef, useState } from "react"
import { useLocation } from "react-router"
import { site } from "../content/site.js"
import useReducedMotion from "../lib/useReducedMotion.js"
import About from "../components/About.jsx"
import Activities from "../components/Activities.jsx"
import Hero from "../components/Hero.jsx"
import { WorkspaceControl } from "../components/PortfolioSession.jsx"
import Projects from "../components/Projects.jsx"
import SessionNavigation from "../components/SessionNavigation.jsx"

const SECTION_IDS = ["home", "about", "projects", "activities"]
const LEGACY_SECTIONS = { experience: "activities", extracurriculars: "activities" }

function resolveSectionId(raw) {
  const cleaned = (raw || "").replace(/^#/, "")
  if (Object.hasOwn(LEGACY_SECTIONS, cleaned)) return LEGACY_SECTIONS[cleaned]
  return SECTION_IDS.includes(cleaned) ? cleaned : "home"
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

export default function HomePage() {
  const { hash } = useLocation()
  const reducedMotion = useReducedMotion()
  const workspace = useContext(WorkspaceControl)
  const splitMode = workspace?.splitMode || "dock"
  const setActiveSection = workspace?.setActiveSection
  const scrollRequest = workspace?.scrollRequest

  const mainRef = useRef(null)
  const suppressSpyUntilRef = useRef(0)
  const lastHandledSeqRef = useRef(scrollRequest?.seq || 0)
  const initialMountRef = useRef(true)
  const prevHashRef = useRef(hash)
  const lastActiveRef = useRef("home")
  const [desktopQuery, setDesktopQuery] = useState(false)
  const [homeReady, setHomeReady] = useState(false)
  const [aboutReady, setAboutReady] = useState(false)
  const [projectsReady, setProjectsReady] = useState(false)
  const [unlockedIndex, setUnlockedIndex] = useState(0)

  const markHomeReady = useCallback(() => setHomeReady(true), [])
  const markAboutReady = useCallback(() => setAboutReady(true), [])
  const markProjectsReady = useCallback(() => setProjectsReady(true), [])

  const unlockUpTo = useCallback((sectionId) => {
    const idx = SECTION_IDS.indexOf(sectionId)
    if (idx > 0) setUnlockedIndex((current) => (idx > current ? idx : current))
  }, [])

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

  const scrollToSection = useCallback((rawId) => {
    const targetId = resolveSectionId(rawId)
    unlockUpTo(targetId)
    suppressSpyUntilRef.current = Date.now() + 650
    lastActiveRef.current = targetId
    setActiveSection?.(targetId)
    if (typeof document === "undefined") return
    const targetEl = document.getElementById(targetId)
    if (targetEl) {
      targetEl.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "start",
      })
    }
  }, [reducedMotion, setActiveSection, unlockUpTo])

  useEffect(() => {
    const isInitial = initialMountRef.current
    const hashChanged = hash !== prevHashRef.current
    const seq = scrollRequest?.seq || 0
    const hasNewRequest = seq !== lastHandledSeqRef.current

    if (hasNewRequest) {
      initialMountRef.current = false
      prevHashRef.current = hash
      lastHandledSeqRef.current = seq
      scrollToSection(scrollRequest.id)
      return undefined
    }

    if (isInitial && !hashChanged) {
      const targetId = resolveSectionId(hash)
      lastActiveRef.current = targetId
      setActiveSection?.(targetId)
      if (hash) {
        suppressSpyUntilRef.current = Date.now() + 650
        const raf = window.requestAnimationFrame(() => {
          initialMountRef.current = false
          prevHashRef.current = hash
          lastHandledSeqRef.current = seq
          scrollToSection(targetId)
        })
        return () => window.cancelAnimationFrame(raf)
      }
      initialMountRef.current = false
      prevHashRef.current = hash
      lastHandledSeqRef.current = seq
      return undefined
    }

    initialMountRef.current = false
    prevHashRef.current = hash
    lastHandledSeqRef.current = seq

    if (hashChanged) {
      scrollToSection(hash)
    }
    return undefined
  }, [hash, scrollRequest, scrollToSection, setActiveSection])

  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return undefined
    const rootEl = findScrollContainer(mainRef.current, splitMode, desktopQuery)
    const scrollTarget = rootEl || window
    let rafId = 0

    const computeActiveSection = () => {
      if (Date.now() < suppressSpyUntilRef.current) return

      if (rootEl) {
        if (rootEl.scrollHeight > rootEl.clientHeight && rootEl.scrollTop + rootEl.clientHeight >= rootEl.scrollHeight - 4) {
          if (lastActiveRef.current !== "activities") {
            lastActiveRef.current = "activities"
            setActiveSection?.("activities")
          }
          return
        }
      } else {
        const docEl = document.documentElement
        if (docEl.scrollHeight > window.innerHeight && window.innerHeight + window.scrollY >= docEl.scrollHeight - 4) {
          if (lastActiveRef.current !== "activities") {
            lastActiveRef.current = "activities"
            setActiveSection?.("activities")
          }
          return
        }
      }

      const rootTop = rootEl ? rootEl.getBoundingClientRect().top : 0
      const rootHeight = rootEl ? rootEl.clientHeight : window.innerHeight
      const probeY = rootTop + Math.min(rootHeight * 0.35, 220)

      let nextSection = "home"
      for (const id of SECTION_IDS) {
        const el = document.getElementById(id)
        if (!el) continue
        const rect = el.getBoundingClientRect()
        if (rect.top <= probeY && rect.bottom > rootTop) {
          nextSection = id
        }
      }

      if (nextSection !== lastActiveRef.current) {
        lastActiveRef.current = nextSection
        setActiveSection?.(nextSection)
      }
      const nextIdx = SECTION_IDS.indexOf(nextSection)
      if (nextIdx > 0) {
        // Unlock earlier sections if the user scrolled straight past them.
        const prevEl = document.getElementById(SECTION_IDS[nextIdx - 1])
        const prevBottom = prevEl?.getBoundingClientRect().bottom
        if (typeof prevBottom === "number" && prevBottom <= rootTop + 8) {
          setUnlockedIndex((current) => (nextIdx > current ? nextIdx : current))
        }
      }
    }

    const scheduleUpdate = () => {
      if (rafId) return
      rafId = window.requestAnimationFrame(() => {
        rafId = 0
        computeActiveSection()
      })
    }

    let observer = null
    if (typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(scheduleUpdate, {
        root: rootEl,
        threshold: [0, 0.25, 0.5],
      })
      for (const id of SECTION_IDS) {
        const el = document.getElementById(id)
        if (el) observer.observe(el)
      }
    }

    scrollTarget.addEventListener("scroll", scheduleUpdate, { passive: true })
    return () => {
      observer?.disconnect()
      scrollTarget.removeEventListener("scroll", scheduleUpdate)
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [splitMode, desktopQuery, setActiveSection])

  return (
    <main ref={mainRef} className="terminal-home">
      {/* React moves <title> and <meta> tags into the page <head> automatically. */}
      <title>{site.title}</title>
      <meta name="description" content={site.description} />

      <Hero onReady={markHomeReady} />
      <About enabled={reducedMotion || homeReady || unlockedIndex >= 1} onReady={markAboutReady} />
      <Projects enabled={reducedMotion || aboutReady || unlockedIndex >= 2} onReady={markProjectsReady} />
      <Activities enabled={reducedMotion || projectsReady || unlockedIndex >= 3} />
      <SessionNavigation />
    </main>
  )
}
