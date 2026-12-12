import React, { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell
} from 'recharts'
import { BarChart3, ShieldAlert, Globe2, ArrowUpRight, Layers, Activity } from 'lucide-react'
import clsx from 'clsx'
import { analyticsService } from '../services/analyticsService'
import { routeService } from '../services/routeService'
import { useRouteStore } from '../store/routeStore'

export default function Analytics() {
  const navigate = useNavigate()
  const { scenario, setOrigin, setDestination, setMode } = useRouteStore()
  const [stateFilter, setStateFilter] = useState('All')

  const { data: connData } = useQuery({
    queryKey: ['connectivity'],
    queryFn: () => analyticsService.getRegionalConnectivity(),
  })
  const { data: disData } = useQuery({
    queryKey: ['disruptions'],
    queryFn: () => analyticsService.getDisruptionTrend(),
  })
  const { data: modelData } = useQuery({
    queryKey: ['models'],
    queryFn: () => analyticsService.getModelDiagnostics(),
  })
  const { data: corridorsData } = useQuery({
    queryKey: ['corridors-analytics', scenario],
    queryFn: () => routeService.getRoutes(scenario),
  })

  const statesSummary = connData?.states || []
  const seasonalExposure = disData?.seasonal_exposure || []
  const riskMetrics = modelData?.risk_and_delay || {}
  const accMetrics = modelData?.accessibility || {}
  const featureImportance = (riskMetrics.feature_importance || []).slice(0, 8)
  const corridors = corridorsData?.routes || []

  const stateOptions = useMemo(
    () => ['All', ...Array.from(new Set(corridors.map((c) => c.target_state))).sort()],
    [corridors]
  )

  const filteredCorridors = useMemo(() => {
    if (stateFilter === 'All') return corridors
    return corridors.filter((c) => c.source_state === stateFilter || c.target_state === stateFilter)
  }, [corridors, stateFilter])

  const inspectCorridor = (c) => {
    setOrigin(c.source)
    setDestination(c.target)
    setMode('safest')
    navigate('/routes')
  }

  return (
    <div className="space-y-6 animate-slide-up">
      {/* Executive Performance Summary */}
      <div className="glass-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="section-title text-base">
              <Activity size={17} className="text-[#155EEF]" /> Regional Network Reliability & Forecast Calibration
            </h2>
            <p className="section-subtitle">
              Evaluated across {riskMetrics.samples_total || 3840} historical North Eastern corridor telemetry records
            </p>
          </div>
          <span className="stat-badge bg-emerald-50 text-emerald-700 border border-emerald-200">
            Telemetry Calibrated
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <p className="font-bold text-[#155EEF]">1. Disruption Risk Engine</p>
            <p className="text-slate-600">Corridor hazard & landslide likelihood scoring</p>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200">
              <div>
                <p className="text-[10px] text-slate-500">Confidence</p>
                <p className="text-sm font-bold text-slate-950">
                  {riskMetrics.disruption_classifier?.roc_auc
                    ? `${Math.round(riskMetrics.disruption_classifier.roc_auc * 1000) / 10}%`
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-500">Precision F1</p>
                <p className="text-sm font-bold text-emerald-600">
                  {riskMetrics.disruption_classifier?.f1_score
                    ? `${Math.round(riskMetrics.disruption_classifier.f1_score * 1000) / 10}%`
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-500">Accuracy</p>
                <p className="text-sm font-bold text-slate-950">
                  {riskMetrics.disruption_classifier?.accuracy
                    ? `${Math.round(riskMetrics.disruption_classifier.accuracy * 1000) / 10}%`
                    : '—'}
                </p>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <p className="font-bold text-amber-700">2. Transit Delay Forecasting</p>
            <p className="text-slate-600">Expected weather & bottleneck ETA buffer</p>
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200">
              <div>
                <p className="text-[10px] text-slate-500">Fit Score</p>
                <p className="text-sm font-bold text-slate-950">
                  {riskMetrics.delay_regressor?.r2_score
                    ? `${Math.round(riskMetrics.delay_regressor.r2_score * 1000) / 10}%`
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-500">Avg Error</p>
                <p className="text-sm font-bold text-amber-700">{riskMetrics.delay_regressor?.mae_minutes ?? '—'} min</p>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <p className="font-bold text-emerald-700">3. Regional Accessibility Index</p>
            <p className="text-slate-600">6-pillar district connectivity & redundancy scoring</p>
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200">
              <div>
                <p className="text-[10px] text-slate-500">Consistency</p>
                <p className="text-sm font-bold text-slate-950">
                  {accMetrics.r2_score ? `${Math.round(accMetrics.r2_score * 1000) / 10}%` : '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-500">Deviation</p>
                <p className="text-sm font-bold text-emerald-600">{accMetrics.mae_points ?? '—'} pts</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Charts row: Key Risk Factors + State Connectivity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="glass-card p-5">
          <p className="section-title text-base mb-1">
            <Layers size={16} className="text-[#155EEF]" /> Primary Disruption Drivers
          </p>
          <p className="section-subtitle mb-4">Top environmental & infrastructure factors impacting NER freight reliability</p>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={featureImportance} layout="vertical" margin={{ top: 0, right: 16, left: 30, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis type="number" tick={{ fill: '#475569', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis dataKey="label" type="category" width={155} tick={{ fill: '#1e293b', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip
                formatter={(v) => [`${(v * 100).toFixed(1)}%`, 'Weight']}
                contentStyle={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', fontSize: '11px', color: '#0f172a' }}
              />
              <Bar dataKey="importance" radius={[0, 4, 4, 0]}>
                {featureImportance.map((_, i) => (
                  <Cell key={i} fill={i < 2 ? '#dc2626' : i < 4 ? '#d97706' : '#155EEF'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="glass-card p-5">
          <p className="section-title text-base mb-1">
            <Globe2 size={16} className="text-emerald-600" /> State-Wise Accessibility vs Monsoon Exposure
          </p>
          <p className="section-subtitle mb-4">Mean accessibility score (0–100) across all 8 NER states</p>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={statesSummary} margin={{ top: 5, right: 10, left: -20, bottom: 15 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="state" tick={{ fill: '#334155', fontSize: 10 }} angle={-15} textAnchor="end" axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#475569', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', fontSize: '11px', color: '#0f172a' }} />
              <Bar dataKey="avg_accessibility" name="Avg Accessibility" fill="#155EEF" radius={[4, 4, 0, 0]} />
              <Bar dataKey="avg_monsoon_days" name="Monsoon Disruption Days" fill="#d97706" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Seasonal Monsoon Risk by State */}
      <div className="glass-card p-5">
        <p className="section-title text-base mb-1">
          <BarChart3 size={16} className="text-amber-600" /> Annual Monsoon Disruption Days by State
        </p>
        <p className="section-subtitle mb-4">Historical average weather & landslide outage days per year</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {seasonalExposure.map((s) => (
            <div key={s.state} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
              <p className="text-[11px] font-medium text-slate-600 truncate">{s.state}</p>
              <p className="text-lg font-bold text-amber-700 mt-1">{s.avg_disruption_days}d</p>
            </div>
          ))}
        </div>
      </div>

      {/* Full NER Corridor Bottleneck & Risk Matrix */}
      <div className="glass-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="section-title text-base">
              <ShieldAlert size={16} className="text-red-600" /> NER Corridor Risk & Bottleneck Matrix
            </p>
            <p className="section-subtitle">
              All {filteredCorridors.length} highway segments ranked by live risk score ({scenario.replace('_', ' ')})
            </p>
          </div>
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#155EEF]"
          >
            {stateOptions.map((st) => (
              <option key={st} value={st}>
                {st === 'All' ? 'All States' : st}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-slate-600 border-b border-slate-200 sticky top-0 bg-slate-50">
              <tr>
                <th className="py-2.5 px-2">Corridor</th>
                <th className="py-2.5 pr-4">Highway</th>
                <th className="py-2.5 pr-4">Distance</th>
                <th className="py-2.5 pr-4">Slope</th>
                <th className="py-2.5 pr-4">Delay Buffer</th>
                <th className="py-2.5 pr-4">Risk Score</th>
                <th className="py-2.5">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCorridors.map((c) => (
                <tr key={c.id} className="hover:bg-blue-50/50">
                  <td className="py-2.5 px-2 font-semibold text-slate-900">
                    {c.source_name} ↔ {c.target_name}
                    <span className="block text-[10px] font-normal text-slate-500">
                      {c.source_state} / {c.target_state}
                    </span>
                  </td>
                  <td className="py-2.5 pr-4 text-slate-600">{c.highway}</td>
                  <td className="py-2.5 pr-4 text-slate-800">{c.distance_km} km</td>
                  <td className="py-2.5 pr-4 text-slate-600">{c.max_gradient_pct}%</td>
                  <td className="py-2.5 pr-4 text-amber-700 font-medium">+{c.total_delay_minutes}m</td>
                  <td className="py-2.5 pr-4">
                    <span
                      className={clsx(
                        'px-2 py-0.5 rounded-full font-semibold',
                        c.risk_score >= 70
                          ? 'bg-red-100 text-red-700'
                          : c.risk_score >= 45
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-700'
                      )}
                    >
                      {c.risk_score}/100
                    </span>
                  </td>
                  <td className="py-2.5">
                    <button
                      onClick={() => inspectCorridor(c)}
                      className="text-[#155EEF] hover:text-[#0D3B82] flex items-center gap-1 font-semibold"
                    >
                      Optimize <ArrowUpRight size={12} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
