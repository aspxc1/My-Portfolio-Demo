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
    { label: "Codeforces", icon: "codeforces", href: "https://codeforces.com/profile/Aspxc1", kind: "link" },
    { label: "Resume", icon: "resume", href: "/resume.pdf", kind: "file" },
  ],
}

export const site = {

  title: `${profile.name} | CE Student`,
  description: `${profile.name}, ${profile.role} at ${profile.school}.`,
}

const focusAreas = ["Backend/Fullstack SWE", "Applied AI/ML", "Competitive Programming"]

export const hero = {
  focusAreas,
  neofetch: [
    { key: "OS", value: `Computer Engineering @ ${profile.school}` },
    { key: "Uptime", value: "2nd year, graduating May 2029" },
    { key: "Focus", value: focusAreas.join(", ") },
    { key: "Location", value: profile.location },
    { key: "Theme", value: "Kanagawa Wave (carp)" },
  ],
}


export const sections = {
  about: { id: "about", path: "~/about", command: "whoami", nav: "About" },
  projects: { id: "projects", path: "~/projects", command: "ls ~/projects", nav: "Projects" },
  activities: {
    id: "activities",
    path: "~/experience",
    command: "git log --oneline",
    nav: "Experience & clubs",
  },
  contact: { id: "contact", path: "~/contact", command: `ping ${profile.handle}`, nav: "Contact" },
}

export const stack = [
  { group: "Languages", items: ["TypeScript/JavaScript", "Python", "Java", "C++"] },
  { group: "Web", items: ["Node.js", "Express.js", "HTML", "CSS"] },
  { group: "Databases", items: ["PostgreSQL", "SQLite", "SQL"] },
  { group: "ML / AI", hidden: true, items: ["PyTorch", "scikit-learn", "NumPy"] },
  { group: "Tools", items: ["Linux", "Git/GitHub", "GitHub Actions CI/CD"] },
]

export const contact = {
  blurb:
    "I'm looking for internships and interesting problems, especially backend/fullstack and Applied AI/ML work. LinkedIn and email are the fastest ways to reach me, and I usually reply within a day.",
}
