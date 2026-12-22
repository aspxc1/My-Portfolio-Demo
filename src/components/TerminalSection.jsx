import useTerminalRun from "../lib/useTerminalRun.js"
import { useEffect } from "react"
import SectionHeading from "./SectionHeading.jsx"
import "./TerminalSection.css"

export default function TerminalSection({ section, roomy = false, enabled = true, onReady, children }) {
  const run = useTerminalRun(section.command, { enabled, triggerOnView: true })
  useEffect(() => {
    if (run.finished) onReady?.()
  }, [run.finished, onReady])

  return (
    <section
      ref={run.ref}
      aria-labelledby={`${section.id}-title`}
      id={section.id}
      className={`terminal-section terminal-run terminal-run--${run.stage}`}
      style={run.style}
    >
      <div className={`container section-inner${roomy ? " section-inner--roomy" : ""}`}>
        <SectionHeading path={section.path} command={section.command} id={`${section.id}-title`} as="h2" />
        <div className="terminal-section__output" inert={!run.finished}>
          {children}
        </div>
      </div>
    </section>
  )
}
