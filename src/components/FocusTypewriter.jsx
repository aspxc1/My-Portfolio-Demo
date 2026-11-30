import { useEffect, useState } from "react"

export default function FocusTypewriter({ phrases, active }) {
  const [index, setIndex] = useState(0)
  const [length, setLength] = useState(0)
  const [erasing, setErasing] = useState(false)
  const phrase = phrases[index]

  useEffect(() => {
    if (!active) return

    let timer
    if (!erasing && length === phrase.length) {
      timer = window.setTimeout(() => setErasing(true), 2000)
    } else if (erasing && length === 0) {
      timer = window.setTimeout(() => {
        setIndex((current) => (current + 1) % phrases.length)
        setErasing(false)
      }, 180)
    } else {
      timer = window.setTimeout(() => {
        setLength(length + (erasing ? -1 : 1))
      }, erasing ? 32 : 65)
    }
    return () => window.clearTimeout(timer)
  }, [active, erasing, length, phrase, phrases.length])

  return (
    <>
      <span className="sr-only">{phrases.join(", ")}</span>
      <span className="hero__focus" aria-hidden="true">
        {phrases.map((text) => (
          <span className="hero__focus-size" key={text}>{text}</span>
        ))}
        <span>{phrase.slice(0, length)}</span>
      </span>
    </>
  )
}
