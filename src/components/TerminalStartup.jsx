import { useEffect, useRef } from "react"
import { site } from "../content/site.js"
import "./TerminalStartup.css"

const STARTUP_DURATION_MS = 1670

const BOOT_LINES = [
  "Kernel & shell initialized",
  "Theme & display surface loaded",
  "Portfolio filesystem mounted",
  "Session ready",
]

/** Short monitor boot sequence; Home terminal mounts once boot completes or is skipped. */
export default function TerminalStartup({ onComplete }) {
  const skipRef = useRef(null)

  useEffect(() => {
    const timer = window.setTimeout(
      () => onComplete(document.activeElement === skipRef.current, false),
      STARTUP_DURATION_MS,
    )
    return () => window.clearTimeout(timer)
  }, [onComplete])

  return (
    <main
      className="terminal-startup"
      aria-label="Terminal startup"
      style={{
        "--startup-duration": `${STARTUP_DURATION_MS}ms`,
      }}
    >
      <title>{site.title}</title>
      <meta name="description" content={site.description} />
      <p role="status" className="sr-only">Starting the portfolio terminal. Press any key to skip.</p>
      <div aria-hidden="true" className="terminal-startup__output">
        {BOOT_LINES.map((line) => (
          <p key={line} className="terminal-startup__line">
            <span className="terminal-startup__ok">[ ok ]</span>
            <span>{line}</span>
          </p>
        ))}
      </div>
      <button
        ref={skipRef}
        type="button"
        className="terminal-startup__skip"
        onClick={() => onComplete(true, true)}
      >
        Skip startup <kbd>any key</kbd>
      </button>
    </main>
  )
}
