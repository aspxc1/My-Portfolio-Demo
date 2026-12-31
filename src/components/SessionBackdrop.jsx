import { memo, useEffect } from "react"
import { getWallpaper } from "../lib/terminalTheme.js"

/** Atmospheric backdrop: optional original wallpaper + subtle token vignette + static film grain. */
function SessionBackdrop({ themeId, accentId, wallpaperId = "none" }) {
  useEffect(() => {
    const root = document.documentElement
    if (themeId && root.dataset.theme !== themeId) root.dataset.theme = themeId
    if (accentId && root.dataset.accent !== accentId) root.dataset.accent = accentId
  }, [themeId, accentId])

  const wp = wallpaperId !== "none" ? getWallpaper(wallpaperId) : null

  return (
    <div className="session__backdrop" aria-hidden="true">
      {wp?.src ? (
        <img
          src={wp.src}
          alt=""
          className="session__backdrop-wallpaper"
          decoding="async"
        />
      ) : null}
      {wp?.id === "washi" ? <div className="session__backdrop-tint" /> : null}
      <div className="session__backdrop-vignette" />
      <div className="session__backdrop-grain" />
    </div>
  )
}

export default memo(SessionBackdrop)
