import { Link } from "react-router"
import StatusBadge from "./StatusBadge.jsx"
import "./ProjectCard.css"

const VISIBLE_STACK = 4

/** One card in the projects grid view. */
export default function ProjectCard({ project, startHere = false }) {
  const hidden = project.stack.length - VISIBLE_STACK
  const stack = project.stack.slice(0, VISIBLE_STACK).join(" · ") + (hidden > 0 ? ` · +${hidden}` : "")
  const cover = project.images?.find((image) => typeof image?.src === "string" && image.src.trim())
  return (
    <li className="project-card-item">
      <Link to={`/projects/${project.slug}`} className="project-card">
        {cover ? (
          <img
            className="project-card__cover"
            src={cover.src}
            alt=""
            loading="lazy"
            decoding="async"
            onError={(event) => { event.currentTarget.hidden = true }}
          />
        ) : null}
        <div className="project-card__top">
          <span className="project-card__category">{`~/${project.category}`}</span>
          <StatusBadge status={project.status} />
        </div>
        <div className="project-card__body">
          <h2 className="project-card__name">{project.name}</h2>
          {startHere ? <span className="project-start">Start here</span> : null}
          <p className="project-card__tagline">{project.tagline}</p>
        </div>
        <p className="project-card__meta">
          {stack} <span aria-hidden="true">{"//"}</span> {project.year}
        </p>
      </Link>
    </li>
  )
}
