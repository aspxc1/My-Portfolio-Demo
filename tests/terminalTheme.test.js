import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { runInNewContext } from "node:vm"
import { APPEARANCE_KEY, SURFACES, THEMES, WALLPAPERS, getSessionTask, normalizeAppearance, readAppearance } from "../src/lib/terminalTheme.js"

test("session task resolves active tmux window metadata for home, sections, and project pages", () => {
  const cases = [
    [{ pathname: "/", hash: "" }, { index: 0, name: "fastfetch", path: "~" }],
    [{ pathname: "/", hash: "#projects" }, { index: 1, name: "yazi", path: "~/projects" }],
    [{ pathname: "/projects/lecture-rag", hash: "" }, { index: 1, name: "man", path: "~/projects/lecture-rag" }],
    [{ pathname: "/", hash: "#activities" }, { index: 2, name: "git-log", path: "~/experience" }],
    [{ pathname: "/", hash: "#experience" }, { index: 2, name: "git-log", path: "~/experience" }],
    [{ pathname: "/", hash: "#about" }, { index: 3, name: "whoami", path: "~/about" }],
  ]
  for (const [location, expected] of cases) {
    assert.deepEqual(getSessionTask(location), expected)
  }
})

test("unknown or inherited object keys fall back to the home session task", () => {
  for (const hash of ["#unknown", "#contact", "#constructor", "#__proto__", "#toString"]) {
    assert.deepEqual(getSessionTask({ pathname: "/", hash }), { index: 0, name: "fastfetch", path: "~" })
  }
})

test("themes, their accents, surfaces, and wallpapers expose unique valid identifiers", () => {
  assert.equal(THEMES[0].surface, "hybrid")
  assert.equal(new Set(THEMES.map((item) => item.id)).size, THEMES.length)
  assert.equal(new Set(SURFACES.map((item) => item.id)).size, SURFACES.length)
  assert.equal(new Set(WALLPAPERS.map((item) => item.id)).size, WALLPAPERS.length)
  assert.deepEqual(WALLPAPERS.map((item) => item.id), ["washi", "wave", "none"])
  const css = readFileSync(new URL("../src/styles/terminalThemes.css", import.meta.url), "utf8")
  for (const theme of THEMES) {
    assert.equal(new Set(theme.accents.map((item) => item.id)).size, theme.accents.length)
    for (const accent of theme.accents) {
      assert.match(css, new RegExp(`--accent-${accent.id}: #[0-9a-f]{6};`, "i"))
    }
  }
})

test("appearance validates stored choices, defaults to Kanagawa Wave with washi wallpaper, and migrates legacy backgrounds", () => {
  const defaults = { theme: "kanagawa", accent: "carp", surface: "auto", wallpaper: "washi", audio: false }
  assert.deepEqual(readAppearance(), defaults)
  assert.deepEqual(normalizeAppearance({ theme: "unknown", accent: "unknown", surface: "unknown", wallpaper: "unknown" }), defaults)
  assert.deepEqual(normalizeAppearance({ theme: "dracula", accent: "carp", background: "crt", audio: true }), {
    theme: "dracula", accent: "cyan", surface: "crt", wallpaper: "washi", audio: true,
  })
  assert.deepEqual(normalizeAppearance({ theme: "paper", accent: "rust", surface: "hybrid", wallpaper: "wave" }), {
    theme: "paper", accent: "rust", surface: "hybrid", wallpaper: "wave", audio: false,
  })
  assert.deepEqual(normalizeAppearance({ theme: "paper", accent: "rust", surface: "flat", wallpaper: "none" }), {
    theme: "paper", accent: "rust", surface: "flat", wallpaper: "none", audio: false,
  })
})

test("saved color settings apply before the app loads and unavailable storage leaves defaults alone", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8")
  const initializer = html.match(/<script>([\s\S]*?)<\/script>/)[1]
  const dataset = {}
  const document = { documentElement: { dataset } }
  const localStorage = { getItem: (key) => key === APPEARANCE_KEY && '{"theme":"paper","accent":"rust","surface":"flat"}' }
  runInNewContext(initializer, { document, localStorage })
  assert.deepEqual(dataset, { theme: "paper", accent: "rust" })
  const blocked = { documentElement: { dataset: {} } }
  runInNewContext(initializer, { document: blocked })
  assert.deepEqual(blocked.documentElement.dataset, {})
})
