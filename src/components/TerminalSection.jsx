import { useEffect } from "react"
import SectionHeading from "./SectionHeading.jsx"
import "./TerminalSection.css"

export default function TerminalSection({ section, roomy = false, onReady, children }) {
  useEffect(() => {
    onReady?.()
  }, [onReady])

  return (
    <section
      aria-labelledby={`${section.id}-title`}
      id={section.id}
      className="terminal-section terminal-run terminal-run--output"
    >
      <div className={`container section-inner${roomy ? " section-inner--roomy" : ""}`}>
        <SectionHeading path={section.path} command={section.command} id={`${section.id}-title`} as="h2" />
        <div className="terminal-section__output">
          {children}
        </div>
      </div>
    </section>
  )
}
