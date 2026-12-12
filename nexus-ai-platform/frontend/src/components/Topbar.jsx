import React, { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Menu, Bell, RefreshCw, Search, CloudRain, Sun, CloudLightning, X, ArrowRight } from 'lucide-react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import { useAlertStore } from '../store/alertStore'
import { useRouteStore } from '../store/routeStore'

const PAGE_TITLES = {
  '/dashboard':     { title: 'Operations Dashboard',   subtitle: 'Real-time corridor telemetry & regional logistics overview' },
  '/map':           { title: 'Smart Logistics Map',    subtitle: 'Interactive North Eastern Region highway & hub map' },
  '/routes':        { title: 'Route Optimizer',        subtitle: 'Multi-objective route planning & fleet dispatch' },
  '/accessibility': { title: 'Accessibility Index',    subtitle: 'District connectivity scores & infrastructure planning' },
  '/alerts':        { title: 'Disruption Alerts',      subtitle: 'Live hazard monitoring & safe detour dispatch' },
  '/assistant':     { title: 'Decision Assistant',     subtitle: 'Interactive logistics intelligence advisor' },
  '/analytics':     { title: 'Regional Analytics',     subtitle: 'Performance insights, corridor bottlenecks & trends' },
}

const QUICK_NAV = [
  { label: 'Operations Dashboard', path: '/dashboard', desc: 'KPIs & live trends' },
  { label: 'Smart Logistics Map', path: '/map', desc: 'Interactive NER street & terrain map' },
  { label: 'Route Optimizer', path: '/routes', desc: 'Corridor & multi-stop fleet planning' },
  { label: 'Accessibility Index', path: '/accessibility', desc: 'District scores & upgrade simulator' },
  { label: 'Disruption Alerts', path: '/alerts', desc: 'Live incidents & detours' },
  { label: 'Decision Assistant', path: '/assistant', desc: 'Ask logistics queries' },
  { label: 'Regional Analytics', path: '/analytics', desc: 'Corridor & state performance' },
]

const NER_QUICK_HUBS = [
  { name: 'Guwahati', state: 'Assam' },
  { name: 'Tawang', state: 'Arunachal Pradesh' },
  { name: 'Itanagar', state: 'Arunachal Pradesh' },
  { name: 'Shillong', state: 'Meghalaya' },
  { name: 'Silchar', state: 'Assam' },
  { name: 'Imphal', state: 'Manipur' },
  { name: 'Aizawl', state: 'Mizoram' },
  { name: 'Kohima', state: 'Nagaland' },
  { name: 'Dimapur', state: 'Nagaland' },
  { name: 'Agartala', state: 'Tripura' },
  { name: 'Gangtok', state: 'Sikkim' },
  { name: 'Dibrugarh', state: 'Assam' },
]

const SCENARIOS = [
  { id: 'normal', label: 'Normal', icon: Sun },
  { id: 'monsoon', label: 'Monsoon', icon: CloudRain },
  { id: 'severe_storm', label: 'Storm', icon: CloudLightning },
]

export default function Topbar({ onMenuClick }) {
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const page = PAGE_TITLES[location.pathname] || { title: 'Yashna Ai', subtitle: '' }
  const { alerts, fetchAlerts } = useAlertStore()
  const { scenario, setScenario, setDestination } = useRouteStore()
  const criticalCount = alerts.filter((a) => a.severity === 'critical').length

  const [refreshing, setRefreshing] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen((prev) => !prev)
      } else if (e.key === 'Escape') {
        setSearchOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const filteredNav = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return QUICK_NAV
    return QUICK_NAV.filter((i) => i.label.toLowerCase().includes(q) || i.desc.toLowerCase().includes(q))
  }, [query])

  const filteredHubs = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return NER_QUICK_HUBS.slice(0, 6)
    return NER_QUICK_HUBS.filter((h) => h.name.toLowerCase().includes(q) || h.state.toLowerCase().includes(q))
  }, [query])

  const handleRefresh = async () => {
    setRefreshing(true)
    await Promise.all([fetchAlerts(), queryClient.invalidateQueries()])
    setTimeout(() => setRefreshing(false), 350)
    toast.success('Telemetry synchronized')
  }

  return (
    <>
      <header className="flex items-center gap-3 px-4 md:px-6 h-[65px] bg-[#0D3B82] text-white border-b border-blue-900/30 shrink-0 z-10 shadow-sm">
        <button
          onClick={onMenuClick}
          className="p-2 rounded-lg text-blue-100 hover:text-white hover:bg-white/15 transition-colors"
          aria-label="Toggle sidebar"
        >
          <Menu size={18} />
        </button>

        <div className="flex-1 min-w-0">
          <h1 className="text-base font-bold text-white leading-none truncate">{page.title}</h1>
          <p className="text-xs text-blue-100/80 mt-1 hidden sm:block truncate">{page.subtitle}</p>
        </div>

        {/* Global Weather Scenario Switcher */}
        <div className="hidden lg:flex items-center gap-1 p-1 rounded-xl bg-white/10 border border-white/15">
          {SCENARIOS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setScenario(id)}
              className={clsx(
                'flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-all',
                scenario === id
                  ? 'bg-white text-[#0D3B82] shadow-sm font-semibold'
                  : 'text-blue-100 hover:text-white hover:bg-white/10'
              )}
              title={`Simulate ${label} weather telemetry`}
            >
              <Icon size={12} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Quick Search button */}
        <button
          onClick={() => setSearchOpen(true)}
          className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/10 border border-white/20 text-blue-100 text-xs hover:bg-white/20 hover:text-white transition-colors"
        >
          <Search size={13} />
          <span>Quick search…</span>
          <kbd className="ml-1 px-1.5 py-0.5 rounded bg-white/15 text-[10px] text-white">⌘K</kbd>
        </button>

        {/* Refresh */}
        <button
          onClick={handleRefresh}
          className="p-2 rounded-lg text-blue-100 hover:text-white hover:bg-white/15 transition-colors"
          title="Refresh telemetry"
        >
          <RefreshCw size={16} className={refreshing ? 'animate-spin text-white' : ''} />
        </button>

        {/* Alerts bell */}
        <button
          onClick={() => navigate('/alerts')}
          className="relative p-2 rounded-lg text-blue-100 hover:text-white hover:bg-white/15 transition-colors"
          title="View active disruption alerts"
        >
          <Bell size={16} />
          {criticalCount > 0 && (
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-400 ring-2 ring-[#0D3B82] animate-pulse" />
          )}
        </button>

        <div className="flex items-center justify-center w-8 h-8 rounded-full bg-white text-[#0D3B82] text-xs font-bold shrink-0 shadow-sm">
          YA
        </div>
      </header>

      {/* Command Palette Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-slate-900/50 backdrop-blur-sm"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200">
              <Search size={16} className="text-slate-400" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search modules or NER hubs (e.g. Tawang, Imphal)..."
                className="flex-1 bg-transparent text-sm text-slate-900 placeholder-slate-400 focus:outline-none"
              />
              <button onClick={() => setSearchOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X size={16} />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-3 space-y-4">
              {filteredNav.length > 0 && (
                <div>
                  <p className="px-2 pb-1.5 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                    Navigation
                  </p>
                  <div className="space-y-1">
                    {filteredNav.map((item) => (
                      <button
                        key={item.path}
                        onClick={() => {
                          navigate(item.path)
                          setSearchOpen(false)
                          setQuery('')
                        }}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left hover:bg-blue-50 transition-colors"
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-900">{item.label}</p>
                          <p className="text-xs text-slate-500">{item.desc}</p>
                        </div>
                        <ArrowRight size={14} className="text-slate-400" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {filteredHubs.length > 0 && (
                <div>
                  <p className="px-2 pb-1.5 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                    Plan Route To Hub
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {filteredHubs.map((hub) => (
                      <button
                        key={hub.name}
                        onClick={() => {
                          setDestination(hub.name)
                          navigate('/routes')
                          setSearchOpen(false)
                          setQuery('')
                        }}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 text-left transition-colors"
                      >
                        <div>
                          <p className="text-xs font-semibold text-slate-900">{hub.name}</p>
                          <p className="text-[10px] text-slate-500">{hub.state}</p>
                        </div>
                        <ArrowRight size={12} className="text-[#155EEF]" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
