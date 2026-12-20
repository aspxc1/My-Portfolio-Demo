import "./Toggle.css"

/** A checkbox-looking button: "[x] all" when pressed, "[ ] all" when not. */
export default function Toggle({ pressed = false, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      className={pressed ? "toggle toggle--active" : "toggle"}
    >
      <span aria-hidden="true" className="toggle__box">
        {pressed ? "[x] " : "[ ] "}
      </span>
      {children}
    </button>
  )
}
