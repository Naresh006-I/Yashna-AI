import React, { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Polyline, CircleMarker, Popup, Tooltip as LeafletTooltip } from 'react-leaflet'
import {
  Layers, AlertTriangle, Navigation, Compass, ShieldAlert,
  Search, ArrowRight, Activity, Warehouse
} from 'lucide-react'
import clsx from 'clsx'
import SmartLeafletMap from '../components/map/SmartLeafletMap'
import { mapService } from '../services/mapService'
import { useRouteStore } from '../store/routeStore'
import ScoreRing from '../components/ui/ScoreRing'

const RISK_COLOR = (score, blocked) => {
  if (blocked) return '#dc2626'
  if (score >= 70) return '#ea580c'
  if (score >= 45) return '#d97706'
  return '#16a34a'
}

export default function MapPage() {
  const navigate = useNavigate()
  const { scenario, setScenario, setOrigin, setDestination } = useRouteStore()

  const [layers, setLayers] = useState({
    corridors: true,
    hubs: true,
    alerts: true,
    accessibility: false,
  })
  const [selectedState, setSelectedState] = useState('All')
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedItem, setSelectedItem] = useState(null)

  const { data, isLoading } = useQuery({
    queryKey: ['map-network', scenario],
    queryFn: () => mapService.getNetwork(scenario),
  })

  const nodes = data?.nodes || []
  const edges = data?.edges || []
  const alerts = data?.alerts || []

  const states = useMemo(
    () => ['All', ...Array.from(new Set(nodes.map((n) => n.state))).sort()],
    [nodes]
  )

  const filteredNodes = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return nodes.filter((n) => {
      const matchState = selectedState === 'All' || n.state === selectedState
      const matchQuery = !q || n.name.toLowerCase().includes(q) || n.district.toLowerCase().includes(q)
      return matchState && matchQuery
    })
  }, [nodes, selectedState, searchTerm])

  const filteredNodeIds = useMemo(() => new Set(filteredNodes.map((n) => n.id)), [filteredNodes])

  const filteredEdges = useMemo(
    () =>
      edges.filter(
        (e) => selectedState === 'All' || filteredNodeIds.has(e.source) || filteredNodeIds.has(e.target)
      ),
    [edges, selectedState, filteredNodeIds]
  )

  const toggleLayer = (key) => setLayers((prev) => ({ ...prev, [key]: !prev[key] }))

  const jumpToRoute = (hubName, asOrigin = false) => {
    if (asOrigin) setOrigin(hubName)
    else setDestination(hubName)
    navigate('/routes')
  }

  return (
    <div className="space-y-4 animate-slide-up">
      {/* Controls bar */}
      <div className="glass-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search NER city or district..."
              className="bg-white border border-slate-300 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#155EEF] w-56"
            />
          </div>

          <select
            value={selectedState}
            onChange={(e) => setSelectedState(e.target.value)}
            className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#155EEF]"
          >
            {states.map((st) => (
              <option key={st} value={st}>
                {st === 'All' ? 'All 8 NER States' : st}
              </option>
            ))}
          </select>

          <select
            value={scenario}
            onChange={(e) => setScenario(e.target.value)}
            className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#155EEF]"
          >
            <option value="normal">Weather: Normal</option>
            <option value="monsoon">Weather: Heavy Monsoon</option>
            <option value="severe_storm">Weather: Severe Storm</option>
          </select>
        </div>

        {/* Layer toggles */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-medium text-slate-500 flex items-center gap-1 mr-1">
            <Layers size={13} /> Overlays:
          </span>
          {[
            { key: 'corridors', label: 'Road Risk' },
            { key: 'hubs', label: 'Hubs' },
            { key: 'alerts', label: 'Disruptions' },
            { key: 'accessibility', label: 'Accessibility' },
          ].map(({ key, label }) => (
            <button
              key={key}
              onClick={() => toggleLayer(key)}
              className={clsx(
                'px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors',
                layers[key]
                  ? 'bg-[#155EEF] text-white border-[#155EEF]'
                  : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Map + Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="glass-card p-3 lg:col-span-2 relative overflow-hidden">
          {isLoading ? (
            <div className="h-[580px] rounded-xl shimmer" />
          ) : (
            <SmartLeafletMap center={[25.95, 92.85]} zoom={7} height="580px" defaultBasemap="street">
              {/* Road Network Corridors */}
              {layers.corridors &&
                filteredEdges.map((edge) => {
                  const color = RISK_COLOR(edge.risk_score, edge.blocked)
                  return (
                    <Polyline
                      key={edge.id}
                      positions={edge.coordinates}
                      pathOptions={{
                        color,
                        weight: edge.blocked ? 5.5 : edge.lanes >= 4 ? 4.5 : 3.2,
                        opacity: edge.blocked ? 0.95 : 0.85,
                        dashArray: edge.blocked ? '6 6' : undefined,
                      }}
                      eventHandlers={{
                        click: () => setSelectedItem({ kind: 'edge', data: edge }),
                      }}
                    >
                      <LeafletTooltip sticky>
                        <div className="text-xs text-slate-900">
                          <p className="font-bold">
                            {edge.source_name} ↔ {edge.target_name}
                          </p>
                          <p className="text-slate-600">
                            {edge.highway} · {edge.distance_km} km
                          </p>
                          <p>
                            Risk: <b>{edge.risk_score}/100</b> · Delay: +{edge.total_delay_minutes}m
                          </p>
                        </div>
                      </LeafletTooltip>
                    </Polyline>
                  )
                })}

              {/* Accessibility Bubbles */}
              {layers.accessibility &&
                filteredNodes.map((node) => {
                  const sc = node.accessibility_score || 60
                  const c = sc >= 70 ? '#16a34a' : sc >= 48 ? '#d97706' : '#dc2626'
                  return (
                    <CircleMarker
                      key={`acc-${node.id}`}
                      center={[node.lat, node.lon]}
                      radius={18}
                      pathOptions={{
                        color: c,
                        fillColor: c,
                        fillOpacity: 0.2,
                        weight: 1.5,
                      }}
                    />
                  )
                })}

              {/* Hub Markers */}
              {layers.hubs &&
                filteredNodes.map((node) => {
                  const color = node.hub_tier === 1 ? '#155EEF' : node.hub_tier === 2 ? '#0284c7' : '#475569'
                  return (
                    <CircleMarker
                      key={node.id}
                      center={[node.lat, node.lon]}
                      radius={node.hub_tier === 1 ? 8 : node.hub_tier === 2 ? 6 : 4.5}
                      pathOptions={{
                        color: '#ffffff',
                        weight: 2,
                        fillColor: color,
                        fillOpacity: 1,
                      }}
                      eventHandlers={{
                        click: () => setSelectedItem({ kind: 'node', data: node }),
                      }}
                    >
                      <Popup>
                        <div className="text-xs space-y-1 text-slate-900">
                          <p className="font-bold text-sm">{node.name}</p>
                          <p className="text-slate-600">
                            {node.district}, {node.state}
                          </p>
                          <p>
                            Elevation: {node.elevation_m}m · Tier {node.hub_tier}
                          </p>
                          <p>
                            Accessibility Index: <b>{node.accessibility_score}/100</b>
                          </p>
                        </div>
                      </Popup>
                    </CircleMarker>
                  )
                })}

              {/* Active Disruption Pulses */}
              {layers.alerts &&
                alerts.map((a) => (
                  <CircleMarker
                    key={a.id}
                    center={a.coordinates}
                    radius={a.severity === 'critical' ? 11 : 8}
                    pathOptions={{
                      color: a.severity === 'critical' ? '#dc2626' : '#d97706',
                      fillColor: a.severity === 'critical' ? '#ef4444' : '#f59e0b',
                      fillOpacity: 0.55,
                      weight: 2,
                    }}
                    eventHandlers={{
                      click: () => setSelectedItem({ kind: 'alert', data: a }),
                    }}
                  >
                    <Popup>
                      <div className="text-xs space-y-1 max-w-[230px] text-slate-900">
                        <p className="font-bold text-red-600">{a.title}</p>
                        <p className="text-slate-700">{a.description}</p>
                        <p className="text-[#155EEF] font-medium">{a.recommendation}</p>
                      </div>
                    </Popup>
                  </CircleMarker>
                ))}
            </SmartLeafletMap>
          )}

          {/* Map Legend */}
          <div className="flex flex-wrap items-center gap-4 px-2 pt-3 text-[11px] font-medium text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-1 rounded bg-emerald-600" /> Low Risk (&lt;45)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-1 rounded bg-amber-600" /> Moderate (45–69)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-1 rounded bg-orange-600" /> High Risk (≥70)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-1 rounded bg-red-600" /> Blocked / Critical Alert
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#155EEF]" /> Tier-1 Hub
            </span>
          </div>
        </div>

        {/* GIS Inspector Panel */}
        <div className="glass-card p-5 flex flex-col justify-between space-y-4">
          {!selectedItem ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-slate-950 font-bold">
                <Activity size={16} className="text-[#155EEF]" />
                <span>NER Corridor Intelligence</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Switch between Street Map, Terrain, and Satellite views using the map control, or click any
                highway corridor, hub marker, or disruption alert to inspect risk scores, expected delays, and
                recommended detours.
              </p>
              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs text-slate-500">Hubs Visible</p>
                  <p className="text-xl font-bold text-slate-950 mt-0.5">{filteredNodes.length}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs text-slate-500">Corridors</p>
                  <p className="text-xl font-bold text-slate-950 mt-0.5">{filteredEdges.length}</p>
                </div>
                <div className="p-3 rounded-xl bg-red-50 border border-red-200">
                  <p className="text-xs text-red-700">Active Alerts</p>
                  <p className="text-xl font-bold text-red-700 mt-0.5">{alerts.length}</p>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <p className="text-xs text-amber-800">High Risk Edges</p>
                  <p className="text-xl font-bold text-amber-800 mt-0.5">
                    {filteredEdges.filter((e) => e.risk_score >= 65).length}
                  </p>
                </div>
              </div>
            </div>
          ) : selectedItem.kind === 'node' ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="stat-badge bg-blue-50 text-[#155EEF] border border-blue-200">
                    Tier {selectedItem.data.hub_tier} Hub
                  </span>
                  <h3 className="text-lg font-bold text-slate-950 mt-2">{selectedItem.data.name}</h3>
                  <p className="text-xs text-slate-600">
                    {selectedItem.data.district}, {selectedItem.data.state}
                  </p>
                </div>
                <ScoreRing score={selectedItem.data.accessibility_score} size={64} strokeWidth={6} label="Access" />
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-slate-500">Elevation</p>
                  <p className="font-bold text-slate-900">{selectedItem.data.elevation_m} m</p>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-slate-500">Warehouse Cap</p>
                  <p className="font-bold text-slate-900">{selectedItem.data.warehouse_capacity_mt.toLocaleString()} MT</p>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-slate-500">Rail / Air</p>
                  <p className="font-bold text-slate-900">
                    {selectedItem.data.has_rail ? 'Rail' : 'No Rail'} · {selectedItem.data.has_airport ? 'Air' : 'No Air'}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-slate-500">Fuel Depots</p>
                  <p className="font-bold text-slate-900">{selectedItem.data.fuel_depots} stations</p>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button onClick={() => jumpToRoute(selectedItem.data.name, true)} className="btn-secondary flex-1 justify-center text-xs py-2">
                  Origin <ArrowRight size={13} />
                </button>
                <button onClick={() => jumpToRoute(selectedItem.data.name, false)} className="btn-primary flex-1 justify-center text-xs py-2">
                  <Navigation size={13} /> Route Here
                </button>
              </div>
            </div>
          ) : selectedItem.kind === 'edge' ? (
            <div className="space-y-4">
              <div>
                <span
                  className={clsx(
                    'stat-badge border',
                    selectedItem.data.risk_score >= 70 ? 'risk-high' : selectedItem.data.risk_score >= 45 ? 'risk-medium' : 'risk-low'
                  )}
                >
                  <ShieldAlert size={11} /> Risk Score {selectedItem.data.risk_score}/100
                </span>
                <h3 className="text-base font-bold text-slate-950 mt-2">
                  {selectedItem.data.source_name} ↔ {selectedItem.data.target_name}
                </h3>
                <p className="text-xs text-slate-600">
                  {selectedItem.data.highway} · {selectedItem.data.road_class}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-slate-500">Distance</p>
                  <p className="font-bold text-slate-900">{selectedItem.data.distance_km} km</p>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-slate-500">Expected Delay</p>
                  <p className="font-bold text-amber-700">+{selectedItem.data.total_delay_minutes} min</p>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-slate-500">Max Gradient</p>
                  <p className="font-bold text-slate-900">{selectedItem.data.max_gradient_pct}%</p>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-slate-500">Disruption Prob</p>
                  <p className="font-bold text-slate-900">{Math.round(selectedItem.data.disruption_probability * 100)}%</p>
                </div>
              </div>

              {selectedItem.data.shap_drivers?.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                    Primary Risk Factors
                  </p>
                  {selectedItem.data.shap_drivers.map((d) => (
                    <div key={d.feature} className="flex items-center justify-between text-xs bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-lg">
                      <span className="text-slate-800">{d.label}</span>
                      <span className={d.impact > 0 ? 'text-red-600 font-mono font-semibold' : 'text-emerald-600 font-mono font-semibold'}>
                        {d.impact > 0 ? `+${d.impact}` : d.impact}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <button
                onClick={() => {
                  setOrigin(selectedItem.data.source_name)
                  setDestination(selectedItem.data.target_name)
                  navigate('/routes')
                }}
                className="btn-primary w-full justify-center text-xs"
              >
                <Navigation size={13} /> Analyze Alternative Detours
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <span className="stat-badge risk-high">
                <AlertTriangle size={11} /> {selectedItem.data.severity.toUpperCase()} ALERT
              </span>
              <h3 className="text-base font-bold text-slate-950">{selectedItem.data.title}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{selectedItem.data.description}</p>
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-slate-800">
                <span className="font-bold text-[#0D3B82]">Recommended Action: </span>
                {selectedItem.data.recommendation}
              </div>
              <button onClick={() => navigate('/alerts')} className="btn-secondary w-full justify-center text-xs">
                Manage in Alerts Center
              </button>
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
            <span className="flex items-center gap-1">
              <Warehouse size={12} /> 32 NER Logistics Hubs
            </span>
            <button onClick={() => navigate('/accessibility')} className="text-[#155EEF] font-semibold hover:underline flex items-center gap-1">
              <Compass size={11} /> Accessibility Scores
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
