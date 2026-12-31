import { useEffect } from "react"
import { sections, stack } from "../content/site.js"
import GitHubMonitor from "./GitHubMonitor.jsx"
import TerminalCommand from "./TerminalCommand.jsx"
import "./About.css"

const section = sections.about
const monitorCommand = "htop"
const stackCommand = "tree ~/stack"

function AboutCommand({ command, children }) {
  return (
    <div className="about__run terminal-run terminal-run--output">
      <p className="about__command"><TerminalCommand command={command} /></p>
      <div className="about__output">{children}</div>
    </div>
  )
}

export default function About({ onReady }) {
  useEffect(() => {
    onReady?.()
  }, [onReady])

  return (
    <section id={section.id} className="terminal-section" aria-labelledby={`${section.id}-title`}>
      <div className="container section-inner section-inner--roomy">
        <h2 id={`${section.id}-title`} className="sr-only">{section.nav}</h2>

        <AboutCommand command={monitorCommand}>
          <GitHubMonitor enabled />
        </AboutCommand>

        <AboutCommand command={stackCommand}>
          <section className="about__stack tui-frame" aria-label="Tech stack">
            <span className="tui-frame__legend" aria-hidden="true">~/stack</span>
            <div className="about__stack-grid">
              {stack.filter(({ hidden }) => !hidden).map(({ group, items }) => (
                <div className="about__stack-group" data-group={group} key={group}>
                  <h2>{group}</h2>
                  <ul role="list">
                    {items.map((item) => (
                      <li key={item}>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </AboutCommand>
      </div>
    </section>
  )
}
