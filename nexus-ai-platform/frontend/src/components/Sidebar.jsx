import React from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
  LayoutDashboard, Map, Route, Compass, AlertTriangle,
  Bot, BarChart3
} from 'lucide-react'
import clsx from 'clsx'

const NAV_ITEMS = [
  { to: '/dashboard',     icon: LayoutDashboard, label: 'Dashboard',         desc: 'Overview & metrics' },
  { to: '/map',           icon: Map,             label: 'Smart Map',         desc: 'Interactive GIS map' },
  { to: '/routes',        icon: Route,           label: 'Route Optimizer',   desc: 'Intelligent routing' },
  { to: '/accessibility', icon: Compass,         label: 'Accessibility',     desc: 'Regional index' },
  { to: '/alerts',        icon: AlertTriangle,   label: 'Disruption Alerts', desc: 'Live incidents' },
  { to: '/assistant',     icon: Bot,             label: 'Decision Assistant',desc: 'Logistics advisor' },
  { to: '/analytics',     icon: BarChart3,       label: 'Analytics',         desc: 'Insights & trends' },
]

export default function Sidebar({ open, onClose }) {
  const location = useLocation()

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-20 bg-slate-900/40 md:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={clsx(
          'flex flex-col h-full bg-gradient-to-b from-[#0D3B82] via-[#12489B] to-[#155EEF] text-white border-r border-blue-900/30 z-30',
          'transition-all duration-300 ease-in-out shrink-0 shadow-lg',
          open ? 'w-64' : 'w-0 md:w-16 overflow-hidden'
        )}
      >
        {/* Brand */}
        <div className="flex items-center gap-3 px-4 py-4 border-b border-white/15 shrink-0 h-[65px]">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-white p-0.5 shadow-sm shrink-0 overflow-hidden">
            <img src="/logo.png" alt="Yashna Ai Logo" className="w-full h-full object-contain" />
          </div>
          {open && (
            <div className="overflow-hidden">
              <p className="text-sm font-bold text-white leading-none tracking-tight">Yashna Ai</p>
              <p className="text-[11px] text-blue-100 mt-1 leading-none whitespace-nowrap">
                NER Intelligence Platform
              </p>
            </div>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-2.5 py-4 space-y-1 overflow-y-auto scrollbar-hidden">
          {open && (
            <p className="px-3 pb-2 text-[10px] font-semibold text-blue-200/80 uppercase tracking-widest">
              Operations
            </p>
          )}
          {NAV_ITEMS.map(({ to, icon: Icon, label, desc }) => {
            const active = location.pathname === to
            return (
              <NavLink
                key={to}
                to={to}
                className={clsx(
                  'flex items-center gap-3 rounded-xl transition-all duration-150 group',
                  open ? 'px-3 py-2.5' : 'px-0 py-2.5 justify-center',
                  active
                    ? 'bg-white text-[#0D3B82] shadow-sm font-semibold'
                    : 'text-blue-100 hover:text-white hover:bg-white/12'
                )}
                title={!open ? label : undefined}
              >
                <Icon
                  size={18}
                  className={clsx(
                    'shrink-0 transition-colors',
                    active ? 'text-[#155EEF]' : 'text-blue-200 group-hover:text-white'
                  )}
                />
                {open && (
                  <div className="overflow-hidden">
                    <p className={clsx('text-sm leading-none', active ? 'font-semibold text-[#0D3B82]' : 'font-medium')}>
                      {label}
                    </p>
                    <p className={clsx('text-[10px] mt-1', active ? 'text-blue-700/80' : 'text-blue-200/75')}>
                      {desc}
                    </p>
                  </div>
                )}
              </NavLink>
            )
          })}
        </nav>

        {/* System Status */}
        {open && (
          <div className="px-3.5 py-3.5 border-t border-white/15 shrink-0">
            <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/10 border border-white/15">
              <div className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse shrink-0" />
              <div>
                <p className="text-xs font-semibold text-white">Network Telemetry Live</p>
                <p className="text-[10px] text-blue-100/80">North Eastern Region · 8 States</p>
              </div>
            </div>
          </div>
        )}
      </aside>
    </>
  )
}
