import { Navigate, Outlet } from 'react-router-dom'
import { useStartup } from '../../features/Settings/hooks/useStartup'

export function ConnectedRoute() {
  const { data: startup } = useStartup()
  // The project line can display its cached preview while connecting. Management needs live SQL.
  return startup?.connected ? <Outlet /> : <Navigate to="/settings" replace />
}
