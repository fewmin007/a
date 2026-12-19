import { NavLink, Route, Routes } from 'react-router-dom'
import { BookOpen, GraduationCap, ShieldCheck } from 'lucide-react'
import { InterpreterPage } from './pages/InterpreterPage'
import { ReferencePage } from './pages/ReferencePage'

export default function App() {
  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <ShieldCheck aria-hidden="true" />
          <div>
            <strong>IRS Transaction Code Explainer</strong>
            <span>Reference aid - local browser processing</span>
          </div>
        </div>
        <nav aria-label="Primary navigation">
          <NavLink to="/" end>Interpreter</NavLink>
          <NavLink to="/reference"><BookOpen aria-hidden="true" /> Code Reference</NavLink>
          <a className="course-link" href={`${import.meta.env.BASE_URL}course-cheat-sheet.html`}>
            <GraduationCap aria-hidden="true" /> Go to Course
          </a>
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<InterpreterPage />} />
          <Route path="/reference" element={<ReferencePage />} />
        </Routes>
      </main>
      <footer>
        Explanations are reference assistance only. Verify against current official IRS guidance and procedures.
      </footer>
    </div>
  )
}
