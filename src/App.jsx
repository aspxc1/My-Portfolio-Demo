import { lazy, Suspense } from "react"
import { Route, Routes } from "react-router"
import SessionTransition from "./components/SessionTransition.jsx"
import HomePage from "./pages/HomePage.jsx"
import PortfolioSession from "./components/PortfolioSession.jsx"

const ProjectPage = lazy(() => import("./pages/ProjectPage.jsx"))
const NotFoundPage = lazy(() => import("./pages/NotFoundPage.jsx"))

/** A single terminal surface; navigation clears one view before revealing another. */
export default function App() {
  return (
    <PortfolioSession>
      <SessionTransition>
        {(location) => (
          <Suspense fallback={<main className="container section-inner" aria-busy="true" />}>
            <Routes location={location}>
              <Route path="/" element={<HomePage />} />
              <Route path="/projects/:slug" element={<ProjectPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        )}
      </SessionTransition>
    </PortfolioSession>
  )
}
