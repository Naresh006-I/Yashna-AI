import React, { useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import { useAlertStore } from '../store/alertStore'

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const { initialized, fetchAlerts } = useAlertStore()

  useEffect(() => {
    if (!initialized) {
      fetchAlerts()
    }
  }, [initialized, fetchAlerts])

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 text-slate-900">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        <Topbar onMenuClick={() => setSidebarOpen((o) => !o)} sidebarOpen={sidebarOpen} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
