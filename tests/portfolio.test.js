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
  { ...baseProject, ctaLabel: "View Project", problem: "The problem to solve.", contribution: "My specific contribution.", outcome: "The measured outcome.", images: [{ src: "/images/project.webp", alt: "Project dashboard", caption: "The main view" }], links: [{ label: "Source", href: "https://github.com/example/media" }] },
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
let ProjectCard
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
  ProjectCard = (await server.ssrLoadModule("/src/components/ProjectCard.jsx")).default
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

test("normal-motion arrival boots Home inside the inset shell and skips on deep links and reduced motion", () => {
  globalThis.window = { matchMedia: () => ({ matches: false }) }
  try {
    for (const path of ["/", "/#home"]) {
      const html = render(path)
      assert.match(html, /class="session session--booting"/)
      assert.match(html, /class="session__window session__window--boot"/)
      assert.match(html, /aria-label="Terminal startup"/)
      assert.equal((html.match(/class="terminal-startup__ok"/g) || []).length, 3)
      assert.match(html, /Skip startup/)
      assert.match(html, /<title>Aaser Mohamed \| CE Student<\/title>/)
      assert.doesNotMatch(html, /monitor__bezel|monitor__stand|tmux-bar|id="hero-title"/)
    }
    for (const path of ["/#projects", "/#activities", "/#about", "/projects/with-images", "/missing"]) {
      assert.doesNotMatch(render(path), /aria-label="Terminal startup"/)
    }

    globalThis.window = { matchMedia: () => ({ matches: true }) }
    assert.doesNotMatch(render("/"), /aria-label="Terminal startup"/)
  } finally {
    delete globalThis.window
  }
})

test("a fresh session renders a frosted inset window over washi wallpaper without monitor chrome, with fallbacks", () => {
  for (const path of ["/", "/#projects", "/#about", "/projects/with-images"]) {
    const html = render(path)
    assert.match(html, /class="session"[^>]+data-theme="kanagawa"[^>]+data-wallpaper="washi"/)
    assert.doesNotMatch(html, /data-surface=|Display surface|Amber VT220|Green Phosphor|Paper Teletype/)
    assert.match(html, /class="session__window"/)
    assert.doesNotMatch(html, /monitor__bezel|monitor__screen|monitor__led|monitor__stand|monitor__neck|monitor__foot/)
    assert.match(html, /class="session__backdrop"/)
    assert.match(html, /<img[^>]+src="\/wallpapers\/washi\.jpg"[^>]+class="session__backdrop-wallpaper"/)
    assert.match(html, /class="session__backdrop-tint"/)
    assert.match(html, /class="session__backdrop-vignette"/)
    assert.match(html, /class="session__backdrop-grain"/)
    assert.match(html, /class="tmux-bar__control"[^>]+aria-expanded="false" aria-controls="[^"]+"/)
    assert.match(html, /class="tmux-bar__settings"[^>]+hidden=""/)
    assert.doesNotMatch(html, /<select\b/)
  }
  const transitionCss = readFileSync(resolve("src/components/SessionTransition.css"), "utf8")
  assert.match(transitionCss, /padding-top:\s*calc\(8px \+ env\(safe-area-inset-top\)\)/)
  assert.match(transitionCss, /@media \(min-width: 768px\)[\s\S]*padding-top:\s*calc\(16px \+ env\(safe-area-inset-top\)\)/)
  assert.match(transitionCss, /backdrop-filter:\s*blur\(18px\)/)
  assert.match(transitionCss, /grayscale\(1\)/)
  assert.match(transitionCss, /mix-blend-mode:\s*color;/)
  assert.doesNotMatch(transitionCss, /data-surface/)
  assert.match(transitionCss, /@media \(prefers-reduced-transparency: reduce\)/)
  assert.match(transitionCss, /@supports not \(\(backdrop-filter: blur\(1px\)\)/)
  const globalCss = readFileSync(resolve("src/styles/global.css"), "utf8")
  assert.match(globalCss, /html\s*\{[^}]*height:\s*100%;[^}]*overflow:\s*hidden;/)
  assert.match(globalCss, /body\s*\{[^}]*height:\s*100%;[^}]*overflow:\s*hidden;/)
  assert.match(globalCss, /\.container\s*\{[^}]*max-width:\s*100%;[^}]*margin-inline:\s*0;[^}]*padding-inline:\s*var\(--terminal-pad-x\);/)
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
    const mainHtml = html.match(/<main\b[\s\S]*?<\/main>/)?.[0] || ""
    assert.doesNotMatch(mainHtml, /project-gallery|<img|Preview/)
  }
})

test("HomePage renders only the active single view with exactly one inline prompt", () => {
  const cases = [
    ["/", "home", "hero-title", ["projects", "activities", "about"], "projects, experience, about, help"],
    ["/#projects", "projects", "projects-title", ["home", "activities", "about"], "home, experience, about, help"],
    ["/#activities", "activities", "activities-title", ["home", "projects", "about"], "home, projects, about, help"],
    ["/#experience", "activities", "activities-title", ["home", "projects", "about"], "home, projects, about, help"],
    ["/#extracurriculars", "activities", "activities-title", ["home", "projects", "about"], "home, projects, about, help"],
    ["/#about", "about", "about-title", ["home", "projects", "activities"], "home, projects, experience, help"],
  ]
  for (const [path, activeId, headingId, excludedIds, expectedHint] of cases) {
    const html = render(path)
    assert.match(html, new RegExp(`id="${activeId}"`))
    assert.match(html, new RegExp(`<h1[^>]+id="${headingId}"`))
    for (const excluded of excludedIds) {
      assert.doesNotMatch(html, new RegExp(`id="${excluded}"`), `${path} must not also render #${excluded}`)
    }
    const promptCount = (html.match(/data-terminal-shell-input/g) || []).length
    assert.equal(promptCount, 1, `${path} must render exactly 1 prompt`)
    assert.match(html, new RegExp(`placeholder="${expectedHint}"`))
  }
})

test("section deep links and legacy aliases match active nav destination and topbar cwd", () => {
  for (const [path, label, cwd] of [
    ["/#projects", "Projects", "~/projects"],
    ["/#activities", "Experience", "~/experience"],
    ["/#experience", "Experience", "~/experience"],
    ["/#extracurriculars", "Experience", "~/experience"],
    ["/#about", "About", "~/about"],
  ]) {
    const html = render(path)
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

test("reduced motion shows all views immediately without waiting, typing, or skip controls", () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) }
  try {
    for (const path of ["/", "/#projects", "/#activities", "/#about"]) {
      const html = render(path)
      assert.doesNotMatch(html, /terminal-run--waiting|terminal-run--typing|terminal-run--queued| inert=""/)
      assert.doesNotMatch(html, /aria-label="Terminal startup"|Skip animation/)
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

test("status bar navigation lists plain-language destinations in approved order", () => {
  for (const path of ["/", "/#projects", "/#activities", "/#about"]) {
    const html = render(path)
    assert.doesNotMatch(html, /aria-label="Portfolio navigation"|\.\/menu\.sh/)
    const nav = html.match(/<nav[^>]+aria-label="Primary navigation"[\s\S]*?<\/nav>/)?.[0]
    assert.ok(nav, `Primary navigation is present at ${path}`)
    const labels = [...nav.matchAll(/<a[^>]+aria-label="([^"]+)"/g)].map(([, label]) => label)
    assert.deepEqual(labels, ["Home", "Projects", "Experience", "About"])
    assert.doesNotMatch(nav, /Contact|ls -la|whoami|git log|ping aaser|cd ~|drwx|lrwx/)
  }
})

test("Neofetch right column places Resume, Email, GitHub, and LinkedIn directly above accent swatches", () => {
  const html = render("/")
  const neofetch = html.match(/<div class="hero__neofetch">[\s\S]*?<\/div>\s*<div class="hero__prompt">/)?.[0] || ""
  assert.ok(neofetch, "Neofetch container is present on Home")
  const contactsIdx = neofetch.indexOf('aria-label="Quick contact links"')
  const swatchesIdx = neofetch.indexOf('aria-label="Terminal accent colors"')
  assert.ok(contactsIdx >= 0 && swatchesIdx > contactsIdx)

  const contacts = neofetch.match(/<nav[^>]+aria-label="Quick contact links"[\s\S]*?<\/nav>/)?.[0] || ""
  const labels = [...contacts.matchAll(/<span>([^<]+)<\/span>/g)].map(([, text]) => text)
  assert.deepEqual(labels, ["Resume", "Email", "GitHub", "LinkedIn"])
  assert.match(contacts, /href="\/resume\.pdf"/)
  assert.match(contacts, /href="mailto:aaserzanaty@gmail.com"/)
  assert.match(contacts, /href="https:\/\/github.com\/aspxc1"/)
  assert.match(contacts, /href="https:\/\/www.linkedin.com\/in\/aaser-mohamed-695611352\/"/)
  assert.doesNotMatch(contacts, /hero__contact-link--primary/)
  assert.doesNotMatch(contacts, /codeforces/i)
})

test("Home is marked as the current tmux window at root", () => {
  const html = render("/")
  assert.match(html, /<a[^>]+aria-label="Home"[^>]+aria-current="page"/)
})

test("About groups cd ~/about, tree ~/stack, and htop under a visible ~/about heading without redundant bio", () => {
  const html = render("/#about")
  assert.match(html, /class="section-heading__path"[^>]*><span>~\/about<\/span>/)
  assert.match(html, /<h1[^>]+id="about-title"[^>]*>[\s\S]*?>cd ~\/about<\/span>/)
  assert.doesNotMatch(html, /about__bio/)
  assert.match(html, /about__command"[^>]*>[\s\S]*?>tree ~\/stack<\/span>/)
  assert.match(html, /about__command"[^>]*>[\s\S]*?>htop<\/span>/)
  assert.ok(html.indexOf('id="about-title"') < html.indexOf("about__stack"))
  assert.ok(html.indexOf("about__stack") < html.indexOf('id="htop-title"'))

  const listing = html.match(/<section class="about__stack[^"]*"[^>]*>([\s\S]*?)<\/section>/)[1]
  assert.deepEqual([...listing.matchAll(/<h2>(.*?)<\/h2>/g)].map((match) => match[1]), ["Languages", "Web", "Databases", "Tools &amp; Testing"])
  assert.deepEqual([...listing.matchAll(/<li><span>(.*?)<\/span><\/li>/g)].map((match) => match[1]), [
    "TypeScript/JavaScript", "Python", "Java", "C++", "Node.js", "Express.js", "RESTful APIs", "HTML", "CSS",
    "PostgreSQL", "SQLite", "SQL", "Drizzle ORM", "Linux", "Git/GitHub", "GitHub Actions CI/CD", "Docker", "Vitest", "Supertest",
  ])
  assert.doesNotMatch(listing, /ML \/ AI/)
  assert.equal((listing.match(/<ul role="list">/g) || []).length, 4)
  assert.match(html, /id="htop-title">GitHub Activity Monitor/)
  assert.match(html, /@aspxc1/)
  assert.match(html, /Loading contribution history/)
  assert.match(html, /Loading repository data/)
  assert.match(html, /Last updated/)
  assert.match(html, /Cached for 1 hour/)
  assert.doesNotMatch(html, /codeforces::/i)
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
  assert.match(facts[0], /Backend SWE and Applied AI\/ML/)
  assert.doesNotMatch(facts[0], /hero__focus/)
  assert.match(facts[0], /Kanagawa Wave \(carp\)/)
  assert.doesNotMatch(facts[0], /Status|Open to internships/)
  assert.doesNotMatch(html, /<details\b|System details/)
  assert.doesNotMatch(html, /<dt>Learning<\/dt>|Backend Development/)
})

test("TerminalArt defaults to --knot followed by --donut and --lattice with centered controls", () => {
  const modes = render("/").matchAll(/class="terminal-art__mode" aria-pressed="(true|false)">([^<]+)<\/button>/g)
  assert.deepEqual(Array.from(modes, ([, pressed, label]) => [label, pressed]), [
    ["--knot", "true"],
    ["--donut", "false"],
    ["--lattice", "false"],
  ])
  const artCss = readFileSync(resolve("src/components/TerminalArt.css"), "utf8")
  assert.match(artCss, /\.terminal-art\s*\{[^}]*align-items:\s*center;/)
  assert.match(artCss, /\.terminal-art__controls\s*\{[^}]*justify-content:\s*center;/)
})

test("project overview precedes the optional gallery without a problem/contribution/outcome synopsis", () => {
  const html = render("/projects/with-images")
  assert.ok(html.includes("Project overview."), "Project overview. is rendered")
  assert.ok(html.indexOf("Project overview.") < html.indexOf("project-gallery"), "Project overview. precedes images")
  assert.doesNotMatch(html, /project-page__context|The problem to solve\.|My specific contribution\.|The measured outcome\./)
  assert.doesNotMatch(html, /id="features"/)
  assert.match(html, /href="\/#projects"[^>]*>All projects/)
  assert.doesNotMatch(html, /Get in touch/)
})

test("small project collections default to the yazi directory list + preview pane without a Start here badge", () => {
  const html = render("/#projects")
  assert.match(html, /projects__rows/)
  assert.match(html, /projects__preview/)
  assert.doesNotMatch(html, /projects__views/)
  assert.doesNotMatch(html, /Start here/)
})

test("Projects preview renders AsciiImageReveal canvas + img for valid images, omits canvas under reduced motion, and omits frame when images are absent/blank", async () => {
  const normalHtml = render("/#projects")
  assert.match(normalHtml, /class="ascii-reveal"/)
  assert.match(normalHtml, /<img[^>]+class="ascii-reveal__img"[^>]+src="\/images\/project\.webp"/)
  assert.match(normalHtml, /<canvas[^>]+class="ascii-reveal__canvas"/)

  globalThis.window = { matchMedia: () => ({ matches: true }) }
  try {
    const reducedProjectsHtml = render("/#projects")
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

test("ProjectGallery hugs natural image proportions without pillarbox backgrounds", () => {
  const galleryCss = readFileSync(resolve("src/components/ProjectGallery.css"), "utf8")
  const imgRule = galleryCss.match(/\.project-gallery img\s*\{[^}]*\}/)?.[0] || ""
  assert.match(imgRule, /width:\s*auto;/)
  assert.match(imgRule, /max-width:\s*100%;/)
  assert.match(imgRule, /height:\s*auto;/)
  assert.doesNotMatch(imgRule, /object-fit:\s*contain|background:\s*var\(--card\)/)
})

test("Projects index omits years and uses View Project / Source CTAs while ProjectPage preserves dates", () => {
  const projectsHtml = render("/#projects")
  assert.doesNotMatch(projectsHtml, /project-row__year|>year<\/span>|2026 ·|man with-images|Case study/)
  assert.match(projectsHtml, /class="projects__preview-open"[^>]*>View Project →/)
  assert.match(projectsHtml, /class="projects__preview-source"[^>]*>Source/)

  const cardHtml = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(ProjectCard, { project: fixtureProjects[0] })))
  assert.doesNotMatch(cardHtml, /\/\/|2026/)

  const detailHtml = render("/projects/with-images")
  assert.match(detailHtml, /<dt>Year<\/dt><dd>2026<\/dd>/)

  const realProjects = JSON.parse(readFileSync(resolve("src/content/projects.json"), "utf8"))
  assert.deepEqual(
    realProjects.map((item) => [item.slug, item.ctaLabel, item.year]),
    [
      ["solis", "View Project", "2026"],
      ["common", "View Project", "2026"],
      ["mips-cpu", "View Project", "2026"],
    ],
  )
})

test("Projects preview wraps body for scrolling while keeping outer frame overflow visible, and global.css disables ligatures", () => {
  const html = render("/#projects")
  assert.match(html, /class="projects__preview tui-frame"[^>]*>[\s\S]*?<div class="projects__preview-body">/)

  const projectsCss = readFileSync(resolve("src/components/Projects.css"), "utf8")
  const desktopBlock = projectsCss.match(/@media \(min-width: 1024px\) \{([\s\S]*?)\n\}/)?.[1] || ""
  assert.match(projectsCss, /\.projects__preview\.tui-frame\s*\{[^}]*overflow:\s*visible;/)
  assert.match(desktopBlock, /\.projects__preview\.tui-frame\s*\{[^}]*position:\s*sticky;/)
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

test("Hero applies Study A typography scale and typing animation properties for neofetch", () => {
  const heroHtml = render("/")
  assert.match(heroHtml, /class="hero__content terminal-run terminal-run--waiting"/)
  assert.match(heroHtml, /--type-timing:steps\(8, end\)/)
  assert.match(heroHtml, /terminal-command__caret-track/)
  assert.match(heroHtml, /class="hero__command"[\s\S]*?>neofetch<\/span>/)

  const heroCss = readFileSync(resolve("src/components/Hero.css"), "utf8")
  assert.match(heroCss, /@media \(min-width: 1440px\)[\s\S]*font-size:\s*2\.625rem;/)
  assert.match(heroCss, /@media \(min-width: 1440px\)[\s\S]*font-size:\s*1rem;/)
  assert.doesNotMatch(heroCss, /min-height:\s*max\(100%/)
})

test("toggles expose their pressed state", () => {
  for (const [pressed, mark] of [[true, "[x] "], [false, "[ ] "]]) {
    const html = renderToStaticMarkup(createElement(Toggle, { pressed }, "all"))
    assert.match(html, new RegExp(`aria-pressed="${pressed}"`))
    assert.equal(html.includes("toggle--active"), pressed)
    assert.ok(html.includes(mark))
  }
})

test("Activities inline duration stays attached to commit metadata", () => {
  const activitiesCss = readFileSync(resolve("src/components/Activities.css"), "utf8")
  const dateRule = activitiesCss.match(/\.activity__date-inline\s*\{[^}]*\}/)?.[0] || ""
  assert.ok(dateRule, ".activity__date-inline rule exists")
  assert.doesNotMatch(dateRule, /margin-inline-start:\s*auto/)
})

test("index.html wires Open Graph and Twitter large-card metadata for 3200x1800 og-preview.png", () => {
  const html = readFileSync(resolve("index.html"), "utf8")
  assert.match(html, /property="og:url" content="https:\/\/aaser\.pages\.dev\/"/)
  assert.match(html, /property="og:image" content="https:\/\/aaser\.pages\.dev\/og-preview\.png"/)
  assert.match(html, /property="og:image:width" content="3200"/)
  assert.match(html, /property="og:image:height" content="1800"/)
  assert.match(html, /name="twitter:card" content="summary_large_image"/)
  assert.match(html, /name="twitter:image" content="https:\/\/aaser\.pages\.dev\/og-preview\.png"/)
  const png = readFileSync(resolve("public/og-preview.png"))
  assert.equal(png.readUInt32BE(16), 3200)
  assert.equal(png.readUInt32BE(20), 1800)
})

test("project rows show how many stack items are hidden", () => {
  for (const [stack, shown] of [[["A", "B", "C"], "A, B, C"], [["A", "B", "C", "D", "E"], "A, B, C +2"]]) {
    const project = { ...fixtureProjects[0], stack }
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(ProjectRow, { project })))
    assert.ok(html.includes(`>${shown}</span>`), shown)
  }
})
