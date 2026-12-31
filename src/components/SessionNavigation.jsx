import { useContext } from "react"
import { sections } from "../content/site.js"
import { WorkspaceControl } from "./PortfolioSession.jsx"
import TerminalShell from "./TerminalShell.jsx"
import "./SessionNavigation.css"

/**
 * Single inline interactive shell prompt directly below non-Home views.
 * Promoted cleanly into the resizable split pane when tmux split mode is active.
 */
export default function SessionNavigation({ path }) {
  const workspace = useContext(WorkspaceControl)
  const splitOpen = Boolean(workspace?.splitMode && workspace.splitMode !== "dock")
  if (splitOpen) return null

  const activeSection = workspace?.activeSection || "home"
  const fallbackPath = sections[activeSection]?.path || "~"

  return (
    <div className="container session-navigation">
      <TerminalShell
        path={workspace?.shellCwd || path || fallbackPath}
        mode="inline"
        onActivate={() => workspace?.setActivePane("shell")}
      />
    </div>
  )
}
