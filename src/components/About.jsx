import { useCallback, useEffect, useRef, useState } from "react"
import { sections, stack } from "../content/site.js"
import useTerminalRun from "../lib/useTerminalRun.js"
import GitHubMonitor from "./GitHubMonitor.jsx"
import TerminalCommand from "./TerminalCommand.jsx"
import "./About.css"

const section = sections.about
const monitorCommand = "htop"
const stackCommand = "tree ~/stack"

function AboutCommand({ command, run, children }) {
  return (
    <div ref={run.ref} className={`about__run terminal-run terminal-run--${run.stage}`} style={run.style}>
      <p className="about__command"><TerminalCommand command={command} /></p>
      <div className="about__output" inert={!run.finished}>{children}</div>
    </div>
  )
}

export default function About({ enabled = true, onReady }) {
  const [skipped, setSkipped] = useState(false)
  const sectionRef = useRef(null)
  const titleRef = useRef(null)
  const skipButton = useRef(null)
  const monitor = useTerminalRun(monitorCommand, { enabled, immediate: skipped, triggerOnView: true })
  const listing = useTerminalRun(stackCommand, { enabled: enabled && monitor.finished, immediate: skipped, triggerOnView: true })

  const skipPlayback = useCallback(() => {
    if (document.activeElement === skipButton.current) {
      const title = titleRef.current || sectionRef.current
      if (title) {
        title.tabIndex = -1
        title.focus({ preventScroll: true })
      }
    }
    setSkipped(true)
  }, [])

  useEffect(() => {
    if (listing.finished) {
      onReady?.()
      return undefined
    }
    function onKeyDown(event) {
      if (
        event.key === "Escape"
        && !event.defaultPrevented
        && !event.altKey
        && !event.ctrlKey
        && !event.metaKey
        && !event.shiftKey
        && (monitor.inView || listing.inView)
        && !sectionRef.current?.closest("[inert]")
      ) {
        event.preventDefault()
        skipPlayback()
      }
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [listing.finished, monitor.inView, listing.inView, onReady, skipPlayback])

  return (
    <section ref={sectionRef} id={section.id} className="terminal-section" aria-labelledby={`${section.id}-title`}>
      <div className="container section-inner section-inner--roomy">
        <h2 ref={titleRef} id={`${section.id}-title`} className="sr-only">{section.nav}</h2>

        <AboutCommand command={monitorCommand} run={monitor}>
          <GitHubMonitor enabled={monitor.finished} />
        </AboutCommand>

        <AboutCommand command={stackCommand} run={listing}>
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

        {!listing.finished ? (
          <button ref={skipButton} type="button" className="about__skip text-link" onClick={skipPlayback}>
            Skip animation
          </button>
        ) : null}
      </div>
    </section>
  )
}
