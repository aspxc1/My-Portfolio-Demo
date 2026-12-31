import { useContext, useEffect, useRef } from "react"
import { useLocation } from "react-router"
import { site } from "../content/site.js"
import About from "../components/About.jsx"
import Activities from "../components/Activities.jsx"
import Hero from "../components/Hero.jsx"
import { WorkspaceControl } from "../components/PortfolioSession.jsx"
import Projects from "../components/Projects.jsx"
import SessionNavigation from "../components/SessionNavigation.jsx"

const SECTION_IDS = ["home", "projects", "activities", "about"]
const LEGACY_SECTIONS = { experience: "activities", extracurriculars: "activities" }

function resolveSectionId(raw) {
  const cleaned = (raw || "").replace(/^#/, "")
  if (Object.hasOwn(LEGACY_SECTIONS, cleaned)) return LEGACY_SECTIONS[cleaned]
  return SECTION_IDS.includes(cleaned) ? cleaned : "home"
}

export default function HomePage() {
  const { hash } = useLocation()
  const workspace = useContext(WorkspaceControl)
  const setActiveSection = workspace?.setActiveSection
  const mainRef = useRef(null)
  const activeSection = resolveSectionId(hash)

  useEffect(() => {
    setActiveSection?.(activeSection)
    const screen = mainRef.current?.closest?.(".session__screen")
    if (screen) screen.scrollTop = 0
  }, [activeSection, setActiveSection])

  return (
    <main ref={mainRef} className="terminal-home">
      <title>{site.title}</title>
      <meta name="description" content={site.description} />

      {activeSection === "home" ? <Hero /> : null}
      {activeSection === "projects" ? (
        <>
          <Projects />
          <SessionNavigation path="~/projects" />
        </>
      ) : null}
      {activeSection === "activities" ? (
        <>
          <Activities />
          <SessionNavigation path="~/experience" />
        </>
      ) : null}
      {activeSection === "about" ? (
        <>
          <About />
          <SessionNavigation path="~/about" />
        </>
      ) : null}
    </main>
  )
}
