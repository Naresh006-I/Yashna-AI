import React, { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Polyline, CircleMarker, Tooltip as LeafletTooltip } from 'react-leaflet'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as ChartTooltip, ResponsiveContainer
} from 'recharts'
import {
  Navigation, ShieldCheck, Zap, Leaf, Clock, AlertTriangle,
  ArrowLeftRight, Mountain, Fuel, CheckCircle2, Truck, Compass
} from 'lucide-react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import SmartLeafletMap from '../components/map/SmartLeafletMap'
import { routeService } from '../services/routeService'
import { useRouteStore } from '../store/routeStore'
import { useAlertStore } from '../store/alertStore'

const MODES = [
  { id: 'balanced', label: 'Optimal Balance', icon: Compass, desc: 'Time vs safety' },
  { id: 'safest', label: 'Safest', icon: ShieldCheck, desc: 'Disaster-avoidant' },
  { id: 'fastest', label: 'Fastest', icon: Zap, desc: 'Minimum ETA' },
  { id: 'eco', label: 'Eco / Terrain', icon: Leaf, desc: 'Low fuel & grade' },
]

const PRESETS = [
  { label: 'Guwahati → Tawang', o: 'Guwahati', d: 'Tawang' },
  { label: 'Guwahati → Imphal', o: 'Guwahati', d: 'Imphal' },
  { label: 'Silchar → Aizawl', o: 'Silchar', d: 'Aizawl' },
  { label: 'Guwahati → Gangtok', o: 'Guwahati', d: 'Gangtok' },
]

function formatDuration(mins) {
  const h = Math.floor(mins / 60)
  const m = Math.round(mins % 60)
  return `${h}h ${m}m`
}

export default function RouteOptimizer() {
  const {
    origin, destination, mode, scenario, avoidDisruptions,
    setOrigin, setDestination, setMode, setScenario, setAvoidDisruptions,
  } = useRouteStore()
  const { alerts } = useAlertStore()

  const [tab, setTab] = useState('p2p')
  const [selectedIndex, setSelectedIndex] = useState(0)

  const [vrpDepot, setVrpDepot] = useState('Guwahati')
  const [vrpStops, setVrpStops] = useState(['Shillong', 'Silchar', 'Dimapur', 'Kohima', 'Imphal'])

  const { data: nodesData } = useQuery({
    queryKey: ['ner-nodes'],
    queryFn: () => routeService.getNodes(),
  })
  const nodes = nodesData?.nodes || []

  const optimizeMutation = useMutation({
    mutationFn: (vars) =>
      routeService.optimize(vars.origin, vars.destination, {
        mode: vars.mode,
        scenario: vars.scenario,
        avoid_disruptions: vars.avoidDisruptions,
      }),
    onSuccess: () => setSelectedIndex(0),
    onError: (err) => toast.error(err.message || 'Route optimization failed'),
  })

  const vrpMutation = useMutation({
    mutationFn: (vars) => routeService.optimizeVRP(vars.depot, vars.stops, vars.scenario),
    onError: (err) => toast.error(err.message || 'Fleet optimization failed'),
  })

  useEffect(() => {
    if (origin && destination && origin !== destination && tab === 'p2p') {
      optimizeMutation.mutate({ origin, destination, mode, scenario, avoidDisruptions })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origin, destination, mode, scenario, avoidDisruptions])

  const allRoutes = useMemo(() => {
    if (!optimizeMutation.data) return []
    return [optimizeMutation.data.primary_route, ...(optimizeMutation.data.alternative_routes || [])]
  }, [optimizeMutation.data])

  const activeRoute = allRoutes[selectedIndex] || allRoutes[0] || null

  const fitCoords = useMemo(() => {
    if (tab === 'vrp' && vrpMutation.data?.coordinates?.length >= 2) {
      return vrpMutation.data.coordinates
    }
    if (activeRoute?.coordinates?.length >= 2) {
      return activeRoute.coordinates
    }
    return null
  }, [tab, activeRoute, vrpMutation.data])

  const toggleVrpStop = (city) => {
    setVrpStops((prev) =>
      prev.includes(city) ? prev.filter((c) => c !== city) : [...prev, city]
    )
  }

  return (
    <div className="space-y-5 animate-slide-up">
      {/* Top mode switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-white border border-slate-200 shadow-sm">
          <button
            onClick={() => setTab('p2p')}
            className={clsx(
              'px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all',
              tab === 'p2p' ? 'bg-[#155EEF] text-white shadow-sm' : 'text-slate-600 hover:text-slate-950'
            )}
          >
            <Navigation size={14} /> Point-to-Point Router
          </button>
          <button
            onClick={() => setTab('vrp')}
            className={clsx(
              'px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all',
              tab === 'vrp' ? 'bg-[#155EEF] text-white shadow-sm' : 'text-slate-600 hover:text-slate-950'
            )}
          >
            <Truck size={14} /> Multi-Stop Fleet Planner
          </button>
        </div>

        {tab === 'p2p' && (
          <div className="flex items-center gap-2 flex-wrap">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                onClick={() => {
                  setOrigin(p.o)
                  setDestination(p.d)
                }}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-xs font-medium text-slate-700 transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === 'p2p' ? (
        <>
          {/* Planner controls */}
          <div className="glass-card p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-4">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Origin Hub</label>
                <select
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  className="select-field text-sm py-2.5"
                >
                  {nodes.map((n) => (
                    <option key={n.id} value={n.name}>
                      {n.name} ({n.state})
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-1 flex justify-center">
                <button
                  onClick={() => {
                    const tmp = origin
                    setOrigin(destination)
                    setDestination(tmp)
                  }}
                  className="p-2.5 rounded-xl bg-slate-100 hover:bg-blue-50 border border-slate-300 text-slate-700 transition-colors"
                  title="Swap origin and destination"
                >
                  <ArrowLeftRight size={16} />
                </button>
              </div>

              <div className="md:col-span-4">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Destination Hub</label>
                <select
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  className="select-field text-sm py-2.5"
                >
                  {nodes.map((n) => (
                    <option key={n.id} value={n.name}>
                      {n.name} ({n.state})
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Weather Condition</label>
                <select
                  value={scenario}
                  onChange={(e) => setScenario(e.target.value)}
                  className="select-field text-sm py-2.5"
                >
                  <option value="normal">Normal Conditions</option>
                  <option value="monsoon">Heavy Monsoon</option>
                  <option value="severe_storm">Severe Storm / Red Alert</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                {MODES.map(({ id, label, icon: Icon, desc }) => (
                  <button
                    key={id}
                    onClick={() => setMode(id)}
                    className={clsx(
                      'flex items-center gap-2 px-3 py-2 rounded-xl border text-xs transition-all',
                      mode === id
                        ? 'bg-[#155EEF] border-[#155EEF] text-white shadow-sm'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    )}
                  >
                    <Icon size={14} />
                    <span className="font-semibold">{label}</span>
                    <span className={clsx('hidden sm:inline text-[10px]', mode === id ? 'text-blue-100' : 'text-slate-400')}>
                      · {desc}
                    </span>
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={avoidDisruptions}
                  onChange={(e) => setAvoidDisruptions(e.target.checked)}
                  className="rounded border-slate-300 text-[#155EEF] focus:ring-[#155EEF]"
                />
                Avoid blocked & high-severity disruptions
              </label>
            </div>
          </div>

          {/* Dispatch Summary banner */}
          {optimizeMutation.data?.ai_summary && (
            <div className="alert-info flex items-start gap-3">
              <Navigation size={17} className="text-[#155EEF] shrink-0 mt-0.5" />
              <div className="text-xs text-slate-800 leading-relaxed">
                <span className="font-bold text-[#0D3B82]">Dispatch Recommendation: </span>
                {optimizeMutation.data.ai_summary.replace(/^AI selected/, 'Recommended route:')}
              </div>
            </div>
          )}

          {/* Route cards + Map */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Alternative selector column */}
            <div className="space-y-3">
              {allRoutes.map((rt, idx) => (
                <button
                  key={rt.route_id}
                  onClick={() => setSelectedIndex(idx)}
                  className={clsx(
                    'w-full text-left glass-card p-4 transition-all border',
                    selectedIndex === idx
                      ? 'border-[#155EEF] ring-2 ring-blue-500/15 bg-blue-50/30'
                      : 'border-slate-200 hover:border-blue-300'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={clsx(
                        'stat-badge border',
                        rt.is_recommended
                          ? 'bg-blue-50 text-[#155EEF] border-blue-200'
                          : 'bg-slate-100 text-slate-700 border-slate-200'
                      )}
                    >
                      {rt.is_recommended && <CheckCircle2 size={11} />}
                      {rt.is_recommended ? `Recommended (${rt.mode})` : `Alternative #${idx}`}
                    </span>
                    <span
                      className={clsx(
                        'text-xs font-bold px-2 py-0.5 rounded-lg',
                        rt.risk_score >= 70
                          ? 'bg-red-100 text-red-700'
                          : rt.risk_score >= 45
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-700'
                      )}
                    >
                      Risk {rt.risk_score}/100
                    </span>
                  </div>

                  <p className="text-xs font-bold text-slate-900 mt-2.5 leading-relaxed">
                    {rt.waypoint_names.join(' → ')}
                  </p>

                  <div className="grid grid-cols-3 gap-2 mt-3 pt-2.5 border-t border-slate-200 text-xs">
                    <div>
                      <p className="text-[10px] text-slate-500">Distance</p>
                      <p className="font-bold text-slate-900">{rt.total_distance_km} km</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500">Total ETA</p>
                      <p className="font-bold text-[#155EEF]">{formatDuration(rt.total_eta_min)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500">Delay Buffer</p>
                      <p className="font-bold text-amber-700">+{rt.predicted_delay_min}m</p>
                    </div>
                  </div>
                </button>
              ))}

              {/* Active Route Key Risk Factors */}
              {activeRoute?.shap_drivers?.length > 0 && (
                <div className="glass-card p-4 space-y-2.5">
                  <p className="text-xs font-bold text-slate-950 flex items-center gap-1.5">
                    <AlertTriangle size={13} className="text-amber-600" />
                    Key Risk Factors · Critical Segment
                  </p>
                  <p className="text-[11px] text-slate-600">{activeRoute.riskiest_segment}</p>
                  <div className="space-y-1.5">
                    {activeRoute.shap_drivers.map((d) => (
                      <div key={d.feature} className="flex items-center justify-between text-xs bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-lg">
                        <span className="text-slate-800">{d.label}</span>
                        <span className={clsx('font-mono font-semibold', d.impact > 0 ? 'text-red-600' : 'text-emerald-600')}>
                          {d.impact > 0 ? `+${d.impact}` : d.impact}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Map + Telemetry */}
            <div className="lg:col-span-2 space-y-4">
              <div className="glass-card p-3">
                <SmartLeafletMap center={[26.2, 92.9]} zoom={7} height="390px" fitCoords={fitCoords}>
                  {/* Alternative routes */}
                  {allRoutes.map((rt, idx) =>
                    idx !== selectedIndex ? (
                      <Polyline
                        key={rt.route_id}
                        positions={rt.coordinates}
                        pathOptions={{ color: '#64748b', weight: 3.5, dashArray: '6 6', opacity: 0.75 }}
                      />
                    ) : null
                  )}

                  {/* Selected active route */}
                  {activeRoute && (
                    <>
                      <Polyline
                        positions={activeRoute.coordinates}
                        pathOptions={{
                          color: activeRoute.risk_score >= 70 ? '#ea580c' : '#155EEF',
                          weight: 5.5,
                          opacity: 0.95,
                        }}
                      />
                      {activeRoute.coordinates.map((coord, i) => (
                        <CircleMarker
                          key={i}
                          center={coord}
                          radius={i === 0 || i === activeRoute.coordinates.length - 1 ? 8 : 5}
                          pathOptions={{
                            color: '#ffffff',
                            weight: 2,
                            fillColor:
                              i === 0 ? '#16a34a' : i === activeRoute.coordinates.length - 1 ? '#dc2626' : '#155EEF',
                            fillOpacity: 1,
                          }}
                        >
                          <LeafletTooltip>{activeRoute.waypoint_names[i]}</LeafletTooltip>
                        </CircleMarker>
                      ))}
                    </>
                  )}

                  {/* Active disruptions */}
                  {alerts.map((a) => (
                    <CircleMarker
                      key={a.id}
                      center={a.coordinates}
                      radius={7}
                      pathOptions={{ color: '#dc2626', fillColor: '#ef4444', fillOpacity: 0.55, weight: 1.5 }}
                    >
                      <LeafletTooltip>{a.title}</LeafletTooltip>
                    </CircleMarker>
                  ))}
                </SmartLeafletMap>
              </div>

              {/* Metrics + Elevation profile */}
              {activeRoute && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="glass-card p-4 space-y-3">
                    <p className="text-xs font-bold text-slate-950 flex items-center gap-1.5">
                      <Mountain size={14} className="text-[#155EEF]" /> Corridor Elevation Profile (m)
                    </p>
                    <ResponsiveContainer width="100%" height={150}>
                      <AreaChart data={activeRoute.elevation_profile} margin={{ top: 5, right: 5, left: -18, bottom: 0 }}>
                        <defs>
                          <linearGradient id="elevGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#155EEF" stopOpacity={0.28} />
                            <stop offset="95%" stopColor="#155EEF" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="hub" tick={{ fill: '#475569', fontSize: 10 }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fill: '#475569', fontSize: 10 }} axisLine={false} tickLine={false} />
                        <ChartTooltip contentStyle={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', fontSize: '11px', color: '#0f172a' }} />
                        <Area type="monotone" dataKey="elevation_m" name="Elevation (m)" stroke="#155EEF" fill="url(#elevGrad)" strokeWidth={2.5} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="glass-card p-4 grid grid-cols-2 gap-3 text-xs content-center">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <p className="text-slate-500 flex items-center gap-1"><Clock size={11} /> Base Drive</p>
                      <p className="text-base font-bold text-slate-950 mt-1">{formatDuration(activeRoute.base_time_min)}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <p className="text-slate-500 flex items-center gap-1"><Mountain size={11} /> Climb Gain</p>
                      <p className="text-base font-bold text-slate-950 mt-1">+{activeRoute.elevation_gain_m} m</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <p className="text-slate-500 flex items-center gap-1"><Fuel size={11} /> Est. Fuel</p>
                      <p className="text-base font-bold text-slate-950 mt-1">{activeRoute.estimated_fuel_liters} L</p>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                      <p className="text-emerald-700 flex items-center gap-1"><Leaf size={11} /> CO₂ Footprint</p>
                      <p className="text-base font-bold text-emerald-700 mt-1">{activeRoute.estimated_co2_kg} kg</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Segment-by-segment breakdown table */}
          {activeRoute?.segments?.length > 0 && (
            <div className="glass-card p-5 overflow-x-auto">
              <h3 className="text-sm font-bold text-slate-950 mb-3">Segment-by-Segment Corridor Telemetry</h3>
              <table className="w-full text-xs text-left">
                <thead className="text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2 pr-4">Segment</th>
                    <th className="py-2 pr-4">Highway</th>
                    <th className="py-2 pr-4">Distance</th>
                    <th className="py-2 pr-4">Gradient</th>
                    <th className="py-2 pr-4">Delay Buffer</th>
                    <th className="py-2 pr-4">Segment ETA</th>
                    <th className="py-2">Risk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeRoute.segments.map((s) => (
                    <tr key={s.edge_id} className="hover:bg-blue-50/50">
                      <td className="py-2.5 pr-4 font-semibold text-slate-900">
                        {s.from_name} → {s.to_name}
                        {s.has_alert && (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[10px] font-semibold">
                            Alert
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-600">{s.highway}</td>
                      <td className="py-2.5 pr-4 text-slate-700">{s.distance_km} km</td>
                      <td className="py-2.5 pr-4 text-slate-600">{s.max_gradient_pct}%</td>
                      <td className="py-2.5 pr-4 text-amber-700 font-medium">+{s.delay_min} min</td>
                      <td className="py-2.5 pr-4 text-slate-900 font-medium">{formatDuration(s.eta_min)}</td>
                      <td className="py-2.5">
                        <span
                          className={clsx(
                            'px-2 py-0.5 rounded-full font-semibold',
                            s.risk_score >= 70
                              ? 'bg-red-100 text-red-700'
                              : s.risk_score >= 45
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-700'
                          )}
                        >
                          {s.risk_score}/100
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        /* Multi-Stop Fleet VRP Tab */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="glass-card p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-950">Multi-Stop Fleet Dispatch</h3>
              <p className="text-xs text-slate-600 mt-1">
                Optimal closed-loop delivery sequencing across multiple NER hubs factoring in live corridor risk & delays.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Origin Depot</label>
              <select value={vrpDepot} onChange={(e) => setVrpDepot(e.target.value)} className="select-field text-sm py-2">
                {nodes.map((n) => (
                  <option key={n.id} value={n.name}>
                    {n.name} ({n.state})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Delivery Stops ({vrpStops.length} selected)
              </label>
              <div className="max-h-56 overflow-y-auto grid grid-cols-2 gap-1.5 pr-1">
                {nodes
                  .filter((n) => n.name !== vrpDepot)
                  .map((n) => {
                    const checked = vrpStops.includes(n.name)
                    return (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => toggleVrpStop(n.name)}
                        className={clsx(
                          'px-2.5 py-1.5 rounded-lg text-xs text-left border transition-colors truncate',
                          checked
                            ? 'bg-[#155EEF] border-[#155EEF] text-white font-semibold'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        )}
                      >
                        {n.name}
                      </button>
                    )
                  })}
              </div>
            </div>

            <button
              onClick={() => vrpMutation.mutate({ depot: vrpDepot, stops: vrpStops, scenario })}
              disabled={vrpMutation.isPending || vrpStops.length < 1}
              className="btn-primary w-full justify-center text-sm"
            >
              <Truck size={15} />
              {vrpMutation.isPending ? 'Computing Optimal Tour...' : 'Solve Multi-Stop Tour'}
            </button>
          </div>

          <div className="lg:col-span-2 space-y-4">
            <div className="glass-card p-3">
              <SmartLeafletMap center={[26.2, 92.9]} zoom={7} height="370px" fitCoords={fitCoords}>
                {vrpMutation.data?.coordinates?.length > 0 && (
                  <>
                    <Polyline
                      positions={vrpMutation.data.coordinates}
                      pathOptions={{ color: '#155EEF', weight: 5, opacity: 0.92 }}
                    />
                    {vrpMutation.data.coordinates.map((c, idx) => (
                      <CircleMarker
                        key={idx}
                        center={c}
                        radius={4.5}
                        pathOptions={{ color: '#ffffff', fillColor: '#16a34a', fillOpacity: 1, weight: 2 }}
                      />
                    ))}
                  </>
                )}
              </SmartLeafletMap>
            </div>

            {vrpMutation.data ? (
              <div className="glass-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="stat-badge bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Optimal Dispatch Sequence
                    </span>
                    <p className="text-sm font-bold text-slate-950 mt-2">
                      {vrpMutation.data.visit_sequence.join(' → ')}
                    </p>
                  </div>
                  <div className="flex gap-4 text-xs">
                    <div>
                      <p className="text-slate-500">Total Distance</p>
                      <p className="text-base font-bold text-slate-950">{vrpMutation.data.total_distance_km} km</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Total Tour ETA</p>
                      <p className="text-base font-bold text-[#155EEF]">{formatDuration(vrpMutation.data.total_eta_min)}</p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  {vrpMutation.data.legs.map((leg) => (
                    <div key={leg.leg_order} className="flex items-center justify-between text-xs bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                      <div>
                        <span className="font-bold text-[#155EEF] mr-2">Leg {leg.leg_order}</span>
                        <span className="font-bold text-slate-900">{leg.from_name} → {leg.to_name}</span>
                        <span className="text-slate-500 ml-2">via {leg.via_nodes.join(' · ')}</span>
                      </div>
                      <span className="text-slate-800 font-mono font-semibold">
                        {leg.distance_km} km · {formatDuration(leg.eta_min)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="glass-card p-6 text-center text-xs text-slate-600">
                Select your NER depot and delivery stops on the left, then click <b>Solve Multi-Stop Tour</b>.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
