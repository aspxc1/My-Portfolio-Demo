import TerminalCommand from "./TerminalCommand.jsx"
import "./SectionHeading.css"

/**
 * The heading at the top of each section:
 *   ~/projects --------------------------------
 *   % ls ~/projects
 */
export default function SectionHeading({ path, command, id, as: Heading = "h1" }) {
  return (
    <header className="section-heading">
      <div className="section-heading__path">
        <span>{path}</span>
        <span aria-hidden="true" className="section-heading__rule" />
      </div>
      <Heading id={id} className="section-heading__title">
        <TerminalCommand command={command} />
      </Heading>
    </header>
  )
}
