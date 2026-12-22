import { memo, useEffect } from "react"

/** Calm atmospheric void backdrop: token-based radial/directional vignette + static film grain. */
function SessionBackdrop({ themeId, accentId }) {
  useEffect(() => {
    const root = document.documentElement
    if (themeId && root.dataset.theme !== themeId) root.dataset.theme = themeId
    if (accentId && root.dataset.accent !== accentId) root.dataset.accent = accentId
  }, [themeId, accentId])

  return (
    <div className="session__backdrop" aria-hidden="true">
      <div className="session__backdrop-vignette" />
      <div className="session__backdrop-grain" />
    </div>
  )
}

export default memo(SessionBackdrop)
