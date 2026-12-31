import assert from "node:assert/strict"
import { test } from "node:test"
import { executeShellCommand, getPromptHint, getShellSuggestion, normalizeVfsPath } from "../src/lib/terminalShell.js"

test("shell navigation aliases, indices, tmux split, and theme commands return structured side-effect intents", () => {
  const navCases = [
    ["home", "/", "~"],
    ["neofetch", "/", "~"],
    ["fastfetch", "/", "~"],
    ["0", "/", "~"],
    ["projects", "/#projects", "~/projects"],
    ["ls ~/projects", "/#projects", "~/projects"],
    ["cd projects", "/#projects", "~/projects"],
    ["1", "/#projects", "~/projects"],
    ["experience", "/#activities", "~/experience"],
    ["activities", "/#activities", "~/experience"],
    ["clubs", "/#activities", "~/experience"],
    ["2", "/#activities", "~/experience"],
    ["about", "/#about", "~/about"],
    ["whoami", "/#about", "~/about"],
    ["3", "/#about", "~/about"],
  ]
  for (const [cmd, expectedRoute, expectedCwd] of navCases) {
    const res = executeShellCommand(cmd)
    assert.equal(res.navigate, expectedRoute, `${cmd} navigate`)
    assert.equal(res.setCwd, expectedCwd, `${cmd} setCwd`)
  }

  const resume = executeShellCommand("resume")
  assert.equal(resume.openUrl, "/resume.pdf")
  assert.equal(resume.external, true)

  const themed = executeShellCommand("theme noir")
  assert.equal(themed.setTheme, "noir")

  const splitV = executeShellCommand("split v")
  assert.equal(splitV.setSplit, "vertical")

  const audioOn = executeShellCommand("audio on")
  assert.equal(audioOn.setAudio, true)

  const copied = executeShellCommand("wl-copy email")
  assert.match(copied.copyText, /@/)

  const cleared = executeShellCommand("clear")
  assert.equal(cleared.clear, true)

  const nextFromHome = executeShellCommand("next", { currentPath: "~" })
  assert.equal(nextFromHome.navigate, "/#projects")
  assert.equal(nextFromHome.setCwd, "~/projects")

  const nextFromProjects = executeShellCommand("next", { currentPath: "~/projects" })
  assert.equal(nextFromProjects.navigate, "/#activities")

  const prevFromProjects = executeShellCommand("prev", { currentPath: "~/projects" })
  assert.equal(prevFromProjects.navigate, "/")
  assert.equal(prevFromProjects.setCwd, "~")

  for (const invalid of ["contact", "ping", "4"]) {
    const res = executeShellCommand(invalid)
    assert.equal(res.isError, true, `${invalid} should error`)
    assert.match(res.lines[0].text, /home, projects, experience, about, resume, help/)
  }

  for (const invalidTheme of ["theme paper", "theme amber", "theme phosphor"]) {
    const res = executeShellCommand(invalidTheme)
    assert.equal(res.lines[0].tone, "error", `${invalidTheme} should error`)
  }
  assert.equal(executeShellCommand("surface crt").isError, true)
  assert.equal(executeShellCommand("wallpaper washi").setWallpaper, "washi")
  assert.equal(executeShellCommand("wallpaper wave").setWallpaper, "wave")
  assert.equal(executeShellCommand("wallpaper none").setWallpaper, "none")
  assert.equal(executeShellCommand("wallpaper off").setWallpaper, "none")

  assert.equal(executeShellCommand("zoom").toggleZoom, true)
})

test("virtual filesystem resolves relative paths, reads files, renders man page, and refuses sudo", () => {
  assert.equal(normalizeVfsPath("~/projects", ".."), "~")
  assert.equal(normalizeVfsPath("~/projects", "../about/stack.toml"), "~/about/stack.toml")

  const readme = executeShellCommand("cat README.md")
  const readmeText = readme.lines.map((line) => line.text).join("\n")
  assert.doesNotMatch(readmeText, /open to internships/i)

  const whoami = executeShellCommand("whoami")
  assert.equal(whoami.lines.length, 2)
  assert.match(whoami.lines[0].text, /aaser \(Aaser Mohamed\)/)
  assert.match(whoami.lines[1].text, /Ain Shams University/)

  const cat = executeShellCommand("cat .config/theme.conf", { theme: "noir", accent: "jade" })
  assert.ok(cat.lines.some((line) => line.text.includes('theme = "noir"')))

  const fetched = executeShellCommand("neofetch", { theme: "noir", accent: "ice" })
  const locationIdx = fetched.lines.findIndex((line) => line.text.startsWith("Location"))
  const themeIdx = fetched.lines.findIndex((line) => line.text.startsWith("Theme"))
  assert.ok(locationIdx >= 0 && themeIdx > locationIdx)
  assert.match(fetched.lines[themeIdx].text, /Ghostty Noir \(ice\)/)

  const man = executeShellCommand("man aaser")
  assert.ok(man.lines.some((line) => line.text.includes("SYNOPSIS")))

  const sudo = executeShellCommand("sudo rm -rf /")
  assert.equal(sudo.isError, true)
  assert.equal(sudo.lines[0].tone, "error")
  assert.match(sudo.lines[0].text, /sudoers/i)
})

test("help emits structured two-column rows and works cleanly with pipes", () => {
  const help = executeShellCommand("help")
  const rows = help.lines.filter((line) => line.kind === "help")
  assert.ok(rows.length >= 15)
  for (const row of rows) {
    assert.equal(typeof row.command, "string")
    assert.equal(typeof row.description, "string")
    assert.equal(typeof row.text, "string")
    assert.ok(row.command.length > 0 && row.description.length > 0)
  }
  assert.ok(rows.some((row) => row.command.startsWith("zoom")))

  const pipedSplit = executeShellCommand("help | grep split")
  assert.ok(pipedSplit.lines.some((line) => line.text.includes("split")))

  const pipedCount = executeShellCommand("help | wc -l")
  assert.equal(Number(pipedCount.lines[0].text), help.lines.length)
})

test("shell pipelines chain cat | grep | wc cleanly", () => {
  const piped = executeShellCommand("cat README.md | grep -i backend | wc -l")
  assert.equal(Number(piped.lines[0].text) >= 1, true)

  const headed = executeShellCommand("ls -la | head -n 3")
  assert.equal(headed.lines.length, 3)
})

test("zsh-style autosuggestion completes commands, themes, accents, and VFS paths", () => {
  assert.equal(getShellSuggestion("them"), "e")
  assert.equal(getShellSuggestion("theme kan"), "agawa")
  assert.equal(getShellSuggestion("accent cr", { accents: [{ id: "carp" }, { id: "crystal" }] }), "ystal")
  assert.equal(getShellSuggestion("cat READ"), "ME.md")
  assert.equal(getShellSuggestion("split v"), "ertical")
  assert.equal(getShellSuggestion("wallp"), "aper")
  assert.equal(getShellSuggestion("wallpaper wa"), "shi")
  assert.equal(getShellSuggestion("wallpaper n"), "one")
  assert.equal(getShellSuggestion("zoo"), "m")
  assert.equal(getShellSuggestion("zoom o"), "ut")
})

test("getPromptHint lists the three other sections plus help", () => {
  const cases = [
    ["~", "projects, experience, about, help"],
    ["~/projects", "home, experience, about, help"],
    ["~/projects/solis", "home, experience, about, help"],
    ["~/experience", "home, projects, about, help"],
    ["~/about", "home, projects, experience, help"],
  ]
  for (const [currentPath, expected] of cases) {
    assert.equal(getPromptHint(currentPath), expected, currentPath)
  }
})
