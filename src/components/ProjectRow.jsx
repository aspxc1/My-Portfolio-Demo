import { Link } from "react-router"
import { statusLabel } from "../lib/projects.js"
import "./ProjectRow.css"

const VISIBLE_STACK = 3

export default function ProjectRow({ project, selected = false, onInspect, linkRef }) {
  const status = statusLabel[project.status]
  const hidden = project.stack.length - VISIBLE_STACK
  const stack = project.stack.slice(0, VISIBLE_STACK).join(", ") + (hidden > 0 ? ` +${hidden}` : "")
  return (
    <div
      className={selected ? "project-row project-row--selected" : "project-row"}
      onMouseEnter={onInspect}
    >
      <Link
        ref={linkRef}
        to={`/projects/${project.slug}`}
        className="project-row__link"
        onFocus={onInspect}
      >
        <span
          className={project.status === "archived" ? "project-row__status project-row__status--archived" : "project-row__status"}
          aria-label={status.label}
        >
          {status.glyph}
        </span>

        <span className="project-row__name">
          {project.name}
        </span>

        <span className="project-row__tagline">{project.tagline}</span>
        <span className="project-row__stack">{stack}</span>
        <span aria-hidden="true" className="project-row__arrow">→</span>
      </Link>

      <button
        type="button"
        className="project-row__inspect"
        aria-pressed={selected}
        aria-label={`Preview ${project.name}`}
        onClick={onInspect}
      >
        {selected ? "selected" : "preview"}
      </button>
    </div>
  )
}
