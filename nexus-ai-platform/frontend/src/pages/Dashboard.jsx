import React from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import {
  Route, Compass, AlertTriangle, Truck, Clock, TrendingUp,
  Activity, Zap, MapPin, ChevronRight, BarChart3
} from 'lucide-react'
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell
} from 'recharts'
import clsx from 'clsx'
import StatCard from '../components/ui/StatCard'
import AlertCard from '../components/ui/AlertCard'
import { analyticsService } from '../services/analyticsService'
import { useRouteStore } from '../store/routeStore'

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload?.length) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs shadow-md">
        <p className="font-bold text-slate-900 mb-1">{label}</p>
        {payload.map((p, i) => (
          <p key={i} style={{ color: p.color }}>
            {p.name}: <span className="font-bold">{p.value}%</span>
          </p>
        ))}
      </div>
    )
  }
  return null
}

export default function Dashboard() {
  const navigate = useNavigate()
  const { scenario, setOrigin, setDestination, setMode } = useRouteStore()

  const { data, isLoading, isError } = useQuery({
    queryKey: ['dashboard', scenario],
    queryFn: () => analyticsService.getDashboardStats(scenario),
    refetchInterval: 30000,
  })

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="h-12 w-72 rounded-xl shimmer" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="h-32 rounded-2xl shimmer" />
          ))}
        </div>
      </div>
    )
  }

  if (isError || !data) {
    return (
      <div className="glass-card p-8 text-center">
        <AlertTriangle className="mx-auto text-amber-500 mb-3" size={32} />
        <h3 className="text-lg font-bold text-slate-950">Telemetry Service Unavailable</h3>
        <p className="text-sm text-slate-600 mt-1">
          Verify the backend service is running on port 8000 and refresh the page.
        </p>
      </div>
    )
  }

  const { kpis, weekly_trend, delivery_trend, state_distribution, high_risk_routes, recent_alerts } = data

  const inspectCorridor = (routeItem) => {
    setOrigin(routeItem.origin_id)
    setDestination(routeItem.destination_id)
    setMode('safest')
    navigate('/routes')
  }

  return (
    <div className="space-y-6 animate-slide-up">
      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-950 tracking-tight">
            Platform Overview
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Real-time corridor intelligence & regional connectivity across 8 North Eastern states
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
            <Activity size={13} className="animate-pulse" />
            Live · Weather: {scenario.replace('_', ' ')}
          </div>
        </div>
      </div>

      {/* KPI Row 1 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={Route}
          label="Corridors Monitored"
          value={kpis.routes_monitored}
          color="blue"
          subtitle={`${kpis.hubs_monitored} hubs · ${kpis.states_covered} states`}
        />
        <StatCard
          icon={Compass}
          label="Avg Accessibility"
          value={kpis.avg_accessibility}
          unit="/100"
          color={kpis.avg_accessibility >= 65 ? 'green' : 'amber'}
          subtitle="Regional connectivity index"
        />
        <StatCard
          icon={AlertTriangle}
          label="Active Disruptions"
          value={kpis.active_disruptions}
          color="red"
          subtitle={`${kpis.critical_disruptions} critical · ${kpis.warning_disruptions} warnings`}
        />
        <StatCard
          icon={Truck}
          label="Network Length"
          value={kpis.total_network_km.toLocaleString()}
          unit="km"
          color="green"
          subtitle={`${kpis.open_corridors}/${kpis.routes_monitored} corridors open`}
        />
      </div>

      {/* KPI Row 2 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={Clock} label="Avg Delay Buffer" value={kpis.avg_eta_delay_min} unit="min" color="blue" />
        <StatCard icon={TrendingUp} label="Network Efficiency" value={kpis.route_efficiency_pct} unit="%" color="green" />
        <StatCard icon={MapPin} label="High-Risk Corridors" value={kpis.high_risk_zones} color="red" subtitle="Risk index ≥ 65/100" />
        <StatCard icon={Zap} label="Forecast Reliability" value={kpis.model_roc_auc} unit="%" color="purple" subtitle="7-day validation score" />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="glass-card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="section-title text-base">
                <BarChart3 size={16} className="text-[#155EEF]" /> Weekly Corridor Performance
              </p>
              <p className="section-subtitle">Efficient vs disrupted network share (%)</p>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={210}>
            <AreaChart data={weekly_trend} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="effGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#155EEF" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#155EEF" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="disGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#dc2626" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#dc2626" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="day" tick={{ fill: '#475569', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#475569', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomTooltip />} />
              <Area type="monotone" dataKey="efficient" name="Efficient" stroke="#155EEF" fill="url(#effGrad)" strokeWidth={2.5} />
              <Area type="monotone" dataKey="disrupted" name="Disrupted" stroke="#dc2626" fill="url(#disGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* State corridor distribution */}
        <div className="glass-card p-5">
          <p className="section-title text-base mb-4">
            <MapPin size={16} className="text-[#155EEF]" /> Corridors by State
          </p>
          <ResponsiveContainer width="100%" height={190}>
            <PieChart>
              <Pie data={state_distribution} cx="50%" cy="50%" innerRadius={52} outerRadius={78} dataKey="value" paddingAngle={3}>
                {state_distribution.map((entry, i) => (
                  <Cell key={i} fill={entry.color} stroke="#ffffff" strokeWidth={2} />
                ))}
              </Pie>
              <Tooltip
                formatter={(v) => [`${v} corridors`, 'Monitored']}
                contentStyle={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', fontSize: '11px', color: '#0f172a' }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="grid grid-cols-2 gap-1.5 mt-2">
            {state_distribution.map((r) => (
              <div key={r.name} className="flex items-center gap-1.5 text-xs text-slate-600 truncate">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: r.color }} />
                <span className="truncate">{r.name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="glass-card p-5">
          <p className="section-title text-base mb-4">
            <TrendingUp size={16} className="text-emerald-600" /> On-Time Delivery Trend
          </p>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={delivery_trend} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="month" tick={{ fill: '#475569', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#475569', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', fontSize: '11px', color: '#0f172a' }} />
              <Bar dataKey="onTime" name="On-Time %" fill="#16a34a" radius={[4, 4, 0, 0]} />
              <Bar dataKey="delayed" name="Delayed %" fill="#dc2626" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* High-risk corridors */}
        <div className="glass-card p-5">
          <div className="flex items-center justify-between mb-4">
            <p className="section-title text-base">
              <AlertTriangle size={16} className="text-red-600" /> High-Risk Corridors
            </p>
            <Link to="/routes" className="text-xs font-semibold text-[#155EEF] hover:text-[#0D3B82] flex items-center gap-1">
              Optimize <ChevronRight size={12} />
            </Link>
          </div>
          <div className="space-y-2.5">
            {high_risk_routes.slice(0, 5).map((r) => (
              <button
                key={r.edge_id}
                onClick={() => inspectCorridor(r)}
                className="w-full flex items-center gap-3 text-left p-2 -mx-2 rounded-xl hover:bg-blue-50/70 transition-colors"
              >
                <div
                  className={clsx(
                    'text-xs font-bold w-8 h-8 rounded-lg flex items-center justify-center shrink-0',
                    r.risk >= 75 ? 'bg-red-100 text-red-700' : r.risk >= 55 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'
                  )}
                >
                  {r.risk}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">{r.route}</p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {r.highway} · {r.type} · +{r.delay_min}m
                  </p>
                </div>
                <div className="w-12 h-1.5 rounded-full bg-slate-200 overflow-hidden shrink-0">
                  <div
                    className={clsx('h-full rounded-full', r.risk >= 75 ? 'bg-red-500' : r.risk >= 55 ? 'bg-amber-500' : 'bg-emerald-500')}
                    style={{ width: `${r.risk}%` }}
                  />
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Recent alerts */}
        <div className="glass-card p-5">
          <div className="flex items-center justify-between mb-4">
            <p className="section-title text-base">
              <Activity size={16} className="text-[#155EEF]" /> Live Disruption Feed
            </p>
            <Link to="/alerts" className="text-xs font-semibold text-[#155EEF] hover:text-[#0D3B82] flex items-center gap-1">
              View all <ChevronRight size={12} />
            </Link>
          </div>
          <div className="space-y-3">
            {recent_alerts.slice(0, 3).map((alert) => (
              <AlertCard key={alert.id} alert={alert} compact />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
