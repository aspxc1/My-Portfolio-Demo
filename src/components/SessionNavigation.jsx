import { useContext } from "react"
import { sections } from "../content/site.js"
import { WorkspaceControl } from "./PortfolioSession.jsx"
import TerminalShell from "./TerminalShell.jsx"
import "./SessionNavigation.css"

/**
 * Full-width interactive shell dock directly below the continuous session.
 * When a tmux vertical/horizontal split pane is open, TerminalShell promotes cleanly
 * into the resizable tmux split pane while keeping full persistent history & scrollback.
 */
export default function SessionNavigation() {
  const workspace = useContext(WorkspaceControl)
  const splitOpen = Boolean(workspace?.splitMode && workspace.splitMode !== "dock")
  if (splitOpen) return null

  const activeSection = workspace?.activeSection || "home"
  const path = sections[activeSection]?.path || "~"

  return (
    <div className="container session-navigation">
      <div className="session-navigation__split">
        <TerminalShell
          path={workspace?.shellCwd || path}
          mode="dock"
          onActivate={() => workspace?.setActivePane("shell")}
        />
      </div>
    </div>
  )
}
