import { useEffect } from 'react'
import { Outlet } from 'react-router-dom'
import toast from 'react-hot-toast'

export function TrackingLayout() {
  useEffect(() => {
    toast.remove()
  }, [])
  return <Outlet />
}
