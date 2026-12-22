import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { after, before, test } from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { prerender } from "react-dom/static"
import { MemoryRouter } from "react-router"
import { createServer } from "vite"

const baseProject = {
  slug: "with-images", name: "Media project", tagline: "A test project", year: "2026",
  status: "shipped", category: "web", stack: ["React"],
  description: ["Project overview."], highlights: [], links: [],
}
const fixtureProjects = [
  { ...baseProject, problem: "The problem to solve.", contribution: "My specific contribution.", outcome: "The measured outcome.", images: [{ src: "/images/project.webp", alt: "Project dashboard", caption: "The main view" }] },
  { ...baseProject, slug: "without-images" },
  { ...baseProject, slug: "empty-images", images: [] },
  { ...baseProject, slug: "null-images", images: null },
  { ...baseProject, slug: "blank-images", images: [{ src: "" }, null, { src: "   " }] },
]
let server
let App
let getProjectNeighbours
let GitHubProcesses
let GitHubHeatmap
let Toggle
let ProjectRow
let AsciiImageReveal
before(async () => {
  server = await createServer({
    cacheDir: "node_modules/.vite-tests",
    server: { middlewareMode: true },
    plugins: [{
      name: "portfolio-test-content",
      enforce: "pre",
      load(id) {
        if (id.replaceAll("\\", "/").endsWith("/src/content/projects.json")) {
          return JSON.stringify(fixtureProjects)
        }
      },
    }],
  })
  App = (await server.ssrLoadModule("/src/App.jsx")).default
  getProjectNeighbours = (await server.ssrLoadModule("/src/lib/projects.js")).getProjectNeighbours
  GitHubProcesses = (await server.ssrLoadModule("/src/components/GitHubProcesses.jsx")).default
  GitHubHeatmap = (await server.ssrLoadModule("/src/components/GitHubHeatmap.jsx")).default
  Toggle = (await server.ssrLoadModule("/src/components/Toggle.jsx")).default
  ProjectRow = (await server.ssrLoadModule("/src/components/ProjectRow.jsx")).default
  AsciiImageReveal = (await server.ssrLoadModule("/src/components/AsciiImageReveal.jsx")).default
  // Route pages are lazy; resolve them once so the synchronous render() helper sees real markup.
  for (const path of ["/projects/with-images", "/missing"]) {
    await prerender(createElement(MemoryRouter, { initialEntries: [path] }, createElement(App)))
  }
})
after(async () => { await server?.close() })

function render(path) {
  return renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] }, createElement(App)))
}

test("normal-motion desktop arrival boots only Home with 4 boot lines and skips on sub-routes, reduced motion, mobile, or replayed session", () => {
  globalThis.window = { matchMedia: () => ({ matches: false }), innerWidth: 1280 }
  try {
    for (const path of ["/", "/#home"]) {
      const html = render(path)
      assert.match(html, /class="session session--booting"/)
      assert.match(html, /aria-label="Terminal startup"/)
      assert.equal((html.match(/class="terminal-startup__ok"/g) || []).length, 4)
      assert.match(html, /--startup-duration:1670ms/)
      assert.match(html, /Skip startup/)
      assert.match(html, /<title>Aaser Mohamed \| CE Student<\/title>/)
      assert.doesNotMatch(html, /session__window|session__backdrop-canvas|tmux-bar|id="hero-title"|terminal-run--typing|\.\/menu\.sh|aria-label="Interactive terminal shell"/)
    }
    for (const path of ["/#about", "/#projects", "/#activities", "/projects/with-images", "/missing"]) {
      assert.doesNotMatch(render(path), /aria-label="Terminal startup"/)
    }

    globalThis.window = {
      matchMedia: () => ({ matches: false }),
      innerWidth: 1280,
      sessionStorage: { getItem: (key) => (key === "portfolio-entrance-played" ? "1" : null) },
    }
    assert.doesNotMatch(render("/"), /aria-label="Terminal startup"/)

    globalThis.window = {
      matchMedia: () => ({ matches: false }),
      innerWidth: 1280,
      sessionStorage: { getItem() { throw new Error("blocked") } },
    }
    assert.match(render("/"), /aria-label="Terminal startup"/)

    globalThis.window = { matchMedia: () => ({ matches: false }), innerWidth: 640 }
    assert.doesNotMatch(render("/"), /aria-label="Terminal startup"/)

    globalThis.window = { matchMedia: () => ({ matches: true }), innerWidth: 1280 }
    assert.doesNotMatch(render("/"), /aria-label="Terminal startup"/)
  } finally {
    delete globalThis.window
  }
})

test("a fresh session starts with Kanagawa Wave, hybrid surface, calm vignette+grain backdrop, and collapsed drawer", () => {
  for (const path of ["/", "/#about", "/projects/with-images"]) {
    const html = render(path)
    assert.match(html, /class="session"[^>]+data-theme="kanagawa"[^>]+data-surface="hybrid"/)
    assert.match(html, /monitor__bezel[\s\S]*monitor__screen[\s\S]*monitor__stand/)
    assert.match(html, /class="session__backdrop"/)
    assert.match(html, /class="session__backdrop-vignette"/)
    assert.match(html, /class="session__backdrop-grain"/)
    assert.doesNotMatch(html, /session__backdrop-canvas|30°02'40"N|ELEV 142M|terminal-starfield/)
    assert.match(html, /class="tmux-bar__control" aria-expanded="false" aria-controls="[^"]+"/)
    assert.match(html, /class="tmux-bar__settings"[^>]+hidden=""/)
    assert.doesNotMatch(html, /<select\b/)
  }
  const transitionCss = readFileSync(resolve("src/components/SessionTransition.css"), "utf8")
  assert.match(transitionCss, /\.session__backdrop-vignette[\s\S]*var\(--backdrop\)[\s\S]*var\(--mantle\)[\s\S]*var\(--background\)/)
  assert.match(transitionCss, /\.session__backdrop-grain[\s\S]*opacity:\s*0\.03;[\s\S]*animation:\s*none;/)
})

test("project details display supplied images with alt text and an optional caption", () => {
  const html = render("/projects/with-images")
  assert.match(html, /WITH-IMAGES\(1\)/)
  assert.match(html, /<img[^>]+src="\/images\/project\.webp"[^>]+alt="Project dashboard"/)
  assert.match(html, /<figcaption[^>]*>The main view<\/figcaption>/)
})

test("ProjectPage renders a single h1 project title without duplicating manbar slug or breadcrumb leaf", () => {
  const html = render("/projects/with-images")
  const h1Matches = html.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/g) || []
  assert.equal(h1Matches.length, 1)
  assert.match(h1Matches[0], /class="project-page__title"[^>]*>Media project<\/h1>/)

  const manbar = html.match(/<div class="project-page__manbar"[^>]*>[\s\S]*?<\/div>/)?.[0] || ""
  assert.equal((manbar.match(/WITH-IMAGES\(1\)/g) || []).length, 1)
  assert.match(manbar, /aaser@portfolio/)
  assert.match(manbar, /Portfolio Manual/)

  const breadcrumb = html.match(/<nav aria-label="Breadcrumb"[^>]*>[\s\S]*?<\/nav>/)?.[0] || ""
  assert.match(breadcrumb, />~<\/a>/)
  assert.match(breadcrumb, />projects<\/a>/)
  assert.doesNotMatch(breadcrumb, /with-images/)
})

test("projects without images have no gallery, gallery heading or reserved image area", () => {
  for (const slug of ["without-images", "empty-images", "null-images", "blank-images"]) {
    let html
    assert.doesNotThrow(() => { html = render(`/projects/${slug}`) })
    assert.doesNotMatch(html, /project-gallery|<img|Screenshots/)
  }
})

test("HomePage renders the continuous vertical session in order with full-width shell dock and zero menu.sh", () => {
  const html = render("/")
  const homeIdx = html.indexOf('id="home"')
  const aboutIdx = html.indexOf('id="about"')
  const projectsIdx = html.indexOf('id="projects"')
  const activitiesIdx = html.indexOf('id="activities"')
  assert.ok(homeIdx >= 0 && homeIdx < aboutIdx && aboutIdx < projectsIdx && projectsIdx < activitiesIdx)

  assert.equal((html.match(/<h1\b/g) || []).length, 1)
  assert.match(html, /<h1 id="hero-title"/)
  for (const id of ["about-title", "projects-title", "activities-title"]) {
    assert.match(html, new RegExp(`<h2[^>]+id="${id}"`))
  }

  assert.match(html, /class="container session-navigation"[\s\S]*aria-label="Interactive terminal shell"/)
  assert.doesNotMatch(html, /\.\/menu\.sh|aria-label="Portfolio navigation"|navigation-jump|site-header|hero__block-caret|class="hero__accent cursor"|Open to internships|contributions in the last year/)

  const navCss = readFileSync(resolve("src/components/SessionNavigation.css"), "utf8")
  assert.match(navCss, /\.session-navigation__split[\s\S]*grid-template-columns:\s*minmax\(0,\s*1fr\);/)
})

test("section deep links and legacy aliases render the continuous session with matching active tmux window", () => {
  for (const [path, label, cwd] of [
    ["/#about", "About", "~/about"],
    ["/#projects", "Projects", "~/projects"],
    ["/#activities", "Experience &amp; clubs", "~/experience"],
    ["/#experience", "Experience &amp; clubs", "~/experience"],
    ["/#extracurriculars", "Experience &amp; clubs", "~/experience"],
  ]) {
    const html = render(path)
    for (const id of ["home", "about", "projects", "activities"]) {
      assert.match(html, new RegExp(`id="${id}"`))
    }
    assert.match(html, new RegExp(`<a[^>]+aria-label="${label}"[^>]+aria-current="page"`))
    assert.match(html, new RegExp(`class="session__topbar-cwd">${cwd}<`))
  }
})

test("unknown fragments, including inherited object keys, safely return to the home terminal", () => {
  for (const hash of ["random", "contact", "constructor", "toString", "__proto__"]) {
    let html
    assert.doesNotThrow(() => { html = render(`/#${hash}`) })
    assert.match(html, /id="hero-title"/)
    assert.match(html, /<a[^>]+aria-label="Home"[^>]+aria-current="page"/)
  }
})

test("scroll-in sections wait in SSR normal motion and render output immediately under reduced motion", () => {
  const normalHtml = render("/")
  assert.match(normalHtml, /id="projects" class="terminal-section terminal-run terminal-run--waiting"/)
  assert.match(normalHtml, /class="terminal-section__output" inert=""/)
  assert.match(normalHtml, /about__run terminal-run terminal-run--queued/)

  globalThis.window = { matchMedia: () => ({ matches: true }) }
  try {
    for (const path of ["/", "/#about", "/#projects", "/#activities"]) {
      const html = render(path)
      assert.doesNotMatch(html, /terminal-run--waiting|terminal-run--typing|terminal-run--queued| inert=""/)
      assert.doesNotMatch(html, /aria-label="Terminal startup"/)
      assert.match(html, /terminal-run--output/)
    }
  } finally {
    delete globalThis.window
  }
})

test("404 renders the actual requested pathname with a fuzzy route suggestion", () => {
  const html = render("/projcts")
  assert.match(html, /zsh: no such file or directory: \/projcts/)
  assert.match(html, /Did you mean/)
  assert.match(html, /~\/projects/)
})

test("tmux windows name destinations clearly across routes without shell commands or portfolio menu", () => {
  for (const path of ["/", "/#about", "/#projects", "/#activities"]) {
    const html = render(path)
    assert.doesNotMatch(html, /aria-label="Portfolio navigation"|\.\/menu\.sh/)
    const windows = html.match(/<nav[^>]+aria-label="Tmux windows"[\s\S]*?<\/nav>/)?.[0]
    assert.ok(windows, `Tmux windows navigation is present at ${path}`)
    for (const label of ["Home", "About", "Projects", "Experience &amp; clubs"]) {
      assert.match(windows, new RegExp(`aria-label="${label}"`))
    }
    assert.doesNotMatch(windows, /Contact|ls -la|whoami|git log|ping aaser|cd ~|drwx|lrwx/)
  }
})

test("the opening profile offers direct email and personal links", () => {
  const html = render("/")
  const contacts = html.match(/<nav[^>]+aria-label="Quick contact links"[\s\S]*?<\/nav>/)?.[0]
  assert.ok(contacts, "Direct contact links are present on the opening profile")
  assert.match(contacts, /href="mailto:aaserzanaty@gmail.com"/)
  assert.match(contacts, /href="https:\/\/github.com\/aspxc1"/)
  assert.match(contacts, /href="https:\/\/www.linkedin.com\/in\/aaser-mohamed-695611352\/"/)
  assert.match(contacts, /href="https:\/\/codeforces.com\/profile\/Aspxc1"/)
})

test("Home is marked as the current tmux window at root", () => {
  const html = render("/")
  assert.match(html, /<a[^>]+aria-label="Home"[^>]+aria-current="page"/)
})

test("About opens directly on htop above tree ~/stack without whoami or a Codeforces widget", () => {
  const html = render("/#about")
  const aboutHtml = html.slice(html.indexOf('id="about"'), html.indexOf('id="projects"'))
  assert.match(aboutHtml, /<h2[^>]+id="about-title"[^>]*>About<\/h2>/)
  assert.doesNotMatch(aboutHtml, /whoami|about__whoami/)
  assert.match(aboutHtml, /about__command"[^>]*>[\s\S]*?>htop<\/span>/)
  assert.match(aboutHtml, /about__command"[^>]*>[\s\S]*?>tree ~\/stack<\/span>/)
  assert.ok(aboutHtml.indexOf('id="htop-title"') < aboutHtml.indexOf("about__stack"))

  const listing = aboutHtml.match(/<section class="about__stack[^"]*"[^>]*>([\s\S]*?)<\/section>/)[1]
  assert.deepEqual([...listing.matchAll(/<h2>(.*?)<\/h2>/g)].map((match) => match[1]), ["Languages", "Web", "Databases", "Tools"])
  assert.deepEqual([...listing.matchAll(/<li><span>(.*?)<\/span><\/li>/g)].map((match) => match[1]), [
    "TypeScript/JavaScript", "Python", "Java", "C++", "Node.js", "Express.js", "RESTful APIs", "HTML", "CSS",
    "PostgreSQL", "SQLite", "SQL", "Linux", "Git/GitHub", "GitHub Actions CI/CD", "Docker",
  ])
  assert.doesNotMatch(listing, /ML \/ AI/)
  assert.equal((listing.match(/<ul role="list">/g) || []).length, 4)
  assert.match(aboutHtml, /id="htop-title">GitHub Activity Monitor/)
  assert.match(aboutHtml, /@aspxc1/)
  assert.match(aboutHtml, /Loading contribution history/)
  assert.match(aboutHtml, /Loading repository data/)
  assert.match(aboutHtml, /Last updated/)
  assert.match(aboutHtml, /Cached for 1 hour/)
  assert.doesNotMatch(aboutHtml, /codeforces::/i)
})

test("reduced motion shows both About outputs immediately without a skip control", () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) }
  try {
    const html = render("/#about")
    assert.equal((html.match(/about__run terminal-run terminal-run--output/g) || []).length, 2)
    assert.doesNotMatch(html, /about__output" inert|Skip animation/)
  } finally {
    delete globalThis.window
  }
})

test("htop heatmap renders interactive calendar cells and day details", () => {
  const weeks = [[
    { date: "2026-11-15", count: 0, level: 0 },
    { date: "2026-11-16", count: 3, level: 2 },
  ]]
  const html = renderToStaticMarkup(createElement(GitHubHeatmap, { weeks }))
  assert.match(html, /data-keyboard-scope="calendar"/)
  assert.match(html, /htop__heat-details/)
  assert.match(html, /3 contributions/)
})

test("htop renders four repos on the first page with a range and paging controls", () => {
  const repos = Array.from({ length: 6 }, (_, i) => ({
    id: i + 1, name: `repo-${i + 1}`, url: `https://github.com/example/repo-${i + 1}`, language: "Python",
    pushedAt: `2026-11-${20 - i}T00:00:00Z`, size: 10,
  }))
  const html = renderToStaticMarkup(createElement(GitHubProcesses, { snapshot: { repos, totalSize: 60 } }))
  assert.equal((html.match(/data-repo=/g) || []).length, 4)
  assert.match(html, /1–4 of 6/)
  assert.match(html, /<button type="button" aria-disabled="true">← Prev/)
  assert.match(html, /<button type="button" aria-disabled="false">Next →/)
  assert.doesNotMatch(html, /repo-5|repo-6/)
})

test("neofetch shows all profile facts together without a disclosure or Learning row", () => {
  const html = render("/")
  const facts = html.match(/<dl class="hero__facts">[\s\S]*?<\/dl>/g)
  assert.equal(facts?.length, 1)
  assert.deepEqual([...facts[0].matchAll(/<dt>([^<]+)<\/dt>/g)].map(([, label]) => label), ["OS", "Uptime", "Focus", "Location", "Theme"])
  assert.match(facts[0], /Kanagawa Wave \(carp\)/)
  assert.doesNotMatch(facts[0], /Status|Open to internships/)
  assert.doesNotMatch(html, /<details\b|System details/)
  assert.doesNotMatch(html, /<dt>Learning<\/dt>|Backend Development/)
})

test("TerminalArt lists the selected lattice first, followed by donut and Giza", () => {
  const modes = render("/").matchAll(/class="terminal-art__mode" aria-pressed="(true|false)">([^<]+)<\/button>/g)
  assert.deepEqual(Array.from(modes, ([, pressed, label]) => [label, pressed]), [
    ["--lattice", "true"],
    ["--donut", "false"],
    ["--giza", "false"],
  ])
})

test("project context and overview precede the optional gallery, with clear return actions", () => {
  const html = render("/projects/with-images")
  for (const text of ["The problem to solve.", "My specific contribution.", "The measured outcome.", "Project overview."]) {
    assert.ok(html.includes(text), `${text} is rendered`)
    assert.ok(html.indexOf(text) < html.indexOf("project-gallery"), `${text} precedes images`)
  }
  assert.doesNotMatch(html, /id="features"/)
  assert.match(html, /href="\/#projects"[^>]*>All projects/)
  assert.match(html, /href="mailto:aaserzanaty@gmail\.com"/)
})

test("small project collections default to the yazi directory list + preview pane with one starting cue", () => {
  const html = render("/#projects")
  assert.match(html, /projects__rows/)
  assert.match(html, /projects__preview/)
  assert.doesNotMatch(html, /projects__views/)
  assert.equal((html.match(/Start here/g) || []).length, 1)
})

test("Projects preview renders AsciiImageReveal canvas + img for valid images, omits canvas under reduced motion, and omits frame when images are absent/blank", async () => {
  const normalHtml = render("/#projects")
  assert.match(normalHtml, /class="ascii-reveal"/)
  assert.match(normalHtml, /<img[^>]+class="ascii-reveal__img"[^>]+src="\/images\/project\.webp"/)
  assert.match(normalHtml, /<canvas[^>]+class="ascii-reveal__canvas"/)

  globalThis.window = { matchMedia: () => ({ matches: true }) }
  try {
    const reducedHtml = render("/#projects")
    const reducedProjectsHtml = reducedHtml.slice(reducedHtml.indexOf('id="projects"'), reducedHtml.indexOf('id="activities"'))
    assert.match(reducedProjectsHtml, /class="ascii-reveal"/)
    assert.match(reducedProjectsHtml, /<img[^>]+class="ascii-reveal__img"[^>]+src="\/images\/project\.webp"/)
    assert.doesNotMatch(reducedProjectsHtml, /ascii-reveal__canvas|<canvas/)
  } finally {
    delete globalThis.window
  }

  for (const emptySrc of ["", null, undefined]) {
    assert.equal(renderToStaticMarkup(createElement(AsciiImageReveal, { src: emptySrc })), "")
  }

  const noImageProjects = fixtureProjects.slice(1)
  for (const project of noImageProjects) {
    const isolatedServer = await createServer({
      cacheDir: "node_modules/.vite-tests",
      server: { middlewareMode: true, hmr: false },
      plugins: [{
        name: `no-image-project-${project.slug}`,
        enforce: "pre",
        load(id) {
          if (id.replaceAll("\\", "/").endsWith("/src/content/projects.json")) {
            return JSON.stringify([project])
          }
        },
      }],
    })
    try {
      const IsolatedProjects = (await isolatedServer.ssrLoadModule("/src/components/Projects.jsx")).default
      const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(IsolatedProjects)))
      assert.match(html, /class="projects__preview tui-frame"/)
      assert.doesNotMatch(html, /ascii-reveal|<canvas|<img/)
    } finally {
      await isolatedServer.close()
    }
  }
})

test("Projects preview wraps body for scrolling while keeping outer frame overflow visible, and global.css disables ligatures", () => {
  const html = render("/#projects")
  assert.match(html, /class="projects__preview tui-frame"[^>]*>[\s\S]*?<div class="projects__preview-body">/)

  const projectsCss = readFileSync(resolve("src/components/Projects.css"), "utf8")
  const desktopBlock = projectsCss.match(/@media \(min-width: 1200px\) \{([\s\S]*)\}\s*$/)?.[1] || ""
  assert.match(desktopBlock, /\.projects__preview\s*\{[^}]*overflow:\s*visible;/)
  assert.match(desktopBlock, /\.projects__preview-body\s*\{[^}]*overflow-y:\s*auto;/)

  const mainJsx = readFileSync(resolve("src/main.jsx"), "utf8")
  const globalBeforeApp = mainJsx.indexOf("./styles/global.css") < mainJsx.indexOf("./App.jsx")
  const qualifiedPreviewSticky = /\.projects__preview\.tui-frame\s*\{[^}]*position:\s*sticky;/.test(desktopBlock)
  const qualifiedPreviewBase = /\.projects__preview\.tui-frame\s*\{[^}]*padding:\s*0;/.test(projectsCss)
  assert.ok(
    globalBeforeApp || (qualifiedPreviewBase && qualifiedPreviewSticky),
    "global.css .tui-frame must not override .projects__preview padding: 0 and position: sticky",
  )

  const globalCss = readFileSync(resolve("src/styles/global.css"), "utf8")
  assert.match(globalCss, /html\s*\{[^}]*font-variant-ligatures:\s*none;/)
  assert.match(globalCss, /html\s*\{[^}]*font-feature-settings:\s*"liga"\s*0,\s*"calt"\s*0;/)
})

test("project neighbours never link to the same project or duplicate the only other project", () => {
  const [a, b, c] = fixtureProjects
  assert.deepEqual(getProjectNeighbours([], "missing"), { prev: null, next: null })
  assert.deepEqual(getProjectNeighbours([a], a.slug), { prev: null, next: null })
  assert.deepEqual(getProjectNeighbours([a, b], a.slug), { prev: null, next: b })
  assert.deepEqual(getProjectNeighbours([a, b], b.slug), { prev: null, next: a })
  assert.deepEqual(getProjectNeighbours([a, b, c], a.slug), { prev: c, next: b })
  assert.deepEqual(getProjectNeighbours([a, b, c], "missing"), { prev: null, next: null })
})

test("terminal command typing and startup expose resolved CSS timing properties", () => {
  const heroHtml = render("/")
  assert.match(heroHtml, /--type-timing:steps\(8, end\)/)
  assert.match(heroHtml, /terminal-command__caret-track/)

  globalThis.window = { matchMedia: () => ({ matches: false }), innerWidth: 1280 }
  try {
    const startupHtml = render("/")
    assert.match(startupHtml, /--startup-duration:1670ms/)
  } finally {
    delete globalThis.window
  }
})

test("toggles expose their pressed state", () => {
  for (const [pressed, mark] of [[true, "[x] "], [false, "[ ] "]]) {
    const html = renderToStaticMarkup(createElement(Toggle, { pressed }, "all"))
    assert.match(html, new RegExp(`aria-pressed="${pressed}"`))
    assert.equal(html.includes("toggle--active"), pressed)
    assert.ok(html.includes(mark))
  }
})

test("project rows show how many stack items are hidden", () => {
  for (const [stack, shown] of [[["A", "B", "C"], "A, B, C"], [["A", "B", "C", "D", "E"], "A, B, C +2"]]) {
    const project = { ...fixtureProjects[0], stack }
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(ProjectRow, { project })))
    assert.ok(html.includes(`>${shown}</span>`), shown)
  }
})
