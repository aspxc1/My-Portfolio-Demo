import assert from "node:assert/strict"
import { test } from "node:test"
import { executeShellCommand, getShellSuggestion, normalizeVfsPath } from "../src/lib/terminalShell.js"

test("shell navigation, tmux split, and theme commands return structured side-effect intents", () => {
  const nav = executeShellCommand("cd projects")
  assert.equal(nav.navigate, "/#projects")
  assert.equal(nav.setCwd, "~/projects")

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

  const direct = executeShellCommand("about")
  assert.equal(direct.navigate, "/#about")
  assert.equal(direct.setCwd, "~/about")

  const nextFromHome = executeShellCommand("next", { currentPath: "~" })
  assert.equal(nextFromHome.navigate, "/#about")
  assert.equal(nextFromHome.setCwd, "~/about")

  const nextFromAbout = executeShellCommand("next", { currentPath: "~/about" })
  assert.equal(nextFromAbout.navigate, "/#projects")

  const prevFromAbout = executeShellCommand("prev", { currentPath: "~/about" })
  assert.equal(prevFromAbout.navigate, "/")
  assert.equal(prevFromAbout.setCwd, "~")

  const byIndex = executeShellCommand("3")
  assert.equal(byIndex.navigate, "/#activities")
  assert.equal(byIndex.setCwd, "~/experience")

  assert.equal(executeShellCommand("contact").isError, true)
  assert.equal(executeShellCommand("ping").isError, true)
  assert.equal(executeShellCommand("4").isError, true)

  assert.equal(executeShellCommand("surface hybrid").setSurface, "hybrid")
  assert.equal(executeShellCommand("bg hybrid").setSurface, "hybrid")
  assert.equal(executeShellCommand("bg flat").setSurface, "flat")

  assert.equal(executeShellCommand("zoom out").setDeskZoom, true)
  assert.equal(executeShellCommand("zoom in").setDeskZoom, false)
  assert.equal(executeShellCommand("zoom", { splitMode: "dock" }).setDeskZoom, "toggle")
  assert.equal(executeShellCommand("zoom", { splitMode: "vertical" }).toggleZoom, true)
  assert.equal(executeShellCommand("zoom invalid").isError, true)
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
  assert.equal(getShellSuggestion("bg h"), "ybrid")
  assert.equal(getShellSuggestion("surface f"), "lat")
  assert.equal(getShellSuggestion("zoo"), "m")
  assert.equal(getShellSuggestion("zoom o"), "ut")
})
