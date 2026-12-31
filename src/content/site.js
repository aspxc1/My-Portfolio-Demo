/**
 * Personal info and site copy. Edit this file to make the site yours.
 * Projects live in projects.json, activities in activities.json. See README.md here for examples.
 */

export const profile = {
  name: "Aaser Mohamed",

  handle: "aaser",
  role: "Computer & AI Engineering student",
  school: "Ain Shams University",
  location: "Cairo, Egypt",
  email: "aaserzanaty@gmail.com",

  links: [
    { label: "GitHub", icon: "github", href: "https://github.com/aspxc1", kind: "link" },
    { label: "LinkedIn", icon: "linkedin", href: "https://www.linkedin.com/in/aaser-mohamed-695611352/", kind: "link" },
    { label: "Resume", icon: "resume", href: "/resume.pdf", kind: "file" },
  ],
}

export const site = {

  title: `${profile.name} | CE Student`,
  description: `${profile.name}, ${profile.role} at ${profile.school}.`,
}

export const hero = {
  neofetch: [
    { key: "OS", value: `Computer Engineering @ ${profile.school}` },
    { key: "Uptime", value: "2nd year, graduating May 2029" },
    { key: "Focus", value: "Backend SWE and Applied AI/ML" },
    { key: "Location", value: profile.location },
    { key: "Theme", value: "Kanagawa Wave (carp)" },
  ],
}


export const sections = {
  about: { id: "about", path: "~/about", command: "cd ~/about", nav: "About" },
  projects: { id: "projects", path: "~/projects", command: "ls ~/projects", nav: "Projects" },
  activities: {
    id: "activities",
    path: "~/experience",
    command: "git log --oneline",
    nav: "Experience & clubs",
  },
}

export const stack = [
  { group: "Languages", items: ["TypeScript/JavaScript", "Python", "Java", "C++"] },
  { group: "Web", items: ["Node.js", "Express.js", "RESTful APIs", "HTML", "CSS"] },
  { group: "Databases", items: ["PostgreSQL", "SQLite", "SQL", "Drizzle ORM"] },
  { group: "ML / AI", hidden: true, items: ["PyTorch", "scikit-learn", "NumPy"] },
  { group: "Tools & Testing", items: ["Linux", "Git/GitHub", "GitHub Actions CI/CD", "Docker", "Vitest", "Supertest"] },
]
