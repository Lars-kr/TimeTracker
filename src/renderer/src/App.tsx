import {
  createMemoryRouter,
  createRoutesFromElements,
  Navigate,
  Route,
  RouterProvider,
} from 'react-router-dom'
import { ApplicationLayout } from './core/startup/ApplicationLayout'
import { ConnectedRoute } from './core/startup/ConnectedRoute'
import { HomePage } from './core/startup/HomePage'
import { ProjectsPage } from './features/Projects/pages/ProjectsPage'
import { ReportsPage } from './features/Reports/pages/ReportsPage'
import { SettingsPage } from './features/Settings/pages/SettingsPage'
import { SessionsPage } from './features/Tracking/pages/SessionsPage'
import { TrackingPage } from './features/Tracking/pages/TrackingPage'
import { ManagementLayout } from './shared/layouts/ManagementLayout'
import { TrackingLayout } from './shared/layouts/TrackingLayout'

// Electron owns the document URL; page navigation stays inside this router.
const router = createMemoryRouter(
  createRoutesFromElements(
    <Route element={<ApplicationLayout />}>
      <Route index element={<HomePage />} />
      <Route element={<ManagementLayout />}>
        <Route path="settings" element={<SettingsPage />} />
        <Route element={<ConnectedRoute />}>
          <Route path="projects" element={<ProjectsPage />} />
          <Route path="sessions" element={<SessionsPage />} />
          <Route path="reports" element={<ReportsPage />} />
        </Route>
      </Route>
      <Route element={<TrackingLayout />}>
        <Route path="bar" element={<TrackingPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Route>,
  ),
)

export function App() {
  return <RouterProvider router={router} />
}
