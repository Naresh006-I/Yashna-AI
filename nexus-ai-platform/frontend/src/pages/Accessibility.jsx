import React, { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  RadarChart, PolarGrid, PolarAngleAxis, Radar, ResponsiveContainer, Tooltip as ChartTooltip
} from 'recharts'
import {
  Compass, Search, Sliders, Sparkles, AlertCircle, CheckCircle2, GitBranch
} from 'lucide-react'
import clsx from 'clsx'
import { accessibilityService } from '../services/accessibilityService'
import ScoreRing from '../components/ui/ScoreRing'

const FACTOR_LABELS = {
  road_connectivity: 'Road Connectivity',
  travel_time: 'Hub Travel Time',
  terrain_ease: 'Terrain Ease',
  weather_resilience: 'Weather Resilience',
  hub_proximity: 'Hub Proximity',
  alternative_routes: 'Alt-Route Redundancy',
}

export default function Accessibility() {
  const [selectedState, setSelectedState] = useState('All')
  const [tierFilter, setTierFilter] = useState('All')
  const [search, setSearch] = useState('')
  const [activeDistrict, setActiveDistrict] = useState(null)

  const [densityBoost, setDensityBoost] = useState(25)
  const [pavedTarget, setPavedTarget] = useState(80)
  const [monsoonReduction, setMonsoonReduction] = useState(30)
  const [hubTimeReduction, setHubTimeReduction] = useState(20)
  const [extraAltRoutes, setExtraAltRoutes] = useState(1)

  const { data, isLoading } = useQuery({
    queryKey: ['accessibility-scores'],
    queryFn: () => accessibilityService.getScores(),
  })

  const districts = data?.districts || []

  useEffect(() => {
    if (!activeDistrict && districts.length > 0) {
      setActiveDistrict(districts[0])
    }
  }, [districts, activeDistrict])

  const simMutation = useMutation({
    mutationFn: (payload) => accessibilityService.simulateUpgrade(payload),
  })

  useEffect(() => {
    if (activeDistrict) {
      simMutation.mutate({
        district: activeDistrict.district,
        road_density_boost_pct: densityBoost,
        paved_ratio_target: pavedTarget,
        monsoon_days_reduction_pct: monsoonReduction,
        hub_time_reduction_pct: hubTimeReduction,
        extra_alt_routes: extraAltRoutes,
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDistrict, densityBoost, pavedTarget, monsoonReduction, hubTimeReduction, extraAltRoutes])

  const states = useMemo(
    () => ['All', ...Array.from(new Set(districts.map((d) => d.state))).sort()],
    [districts]
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return districts.filter((d) => {
      const mState = selectedState === 'All' || d.state === selectedState
      const mTier = tierFilter === 'All' || d.tier === tierFilter
      const mQuery =
        !q ||
        d.district.toLowerCase().includes(q) ||
        d.hub_name.toLowerCase().includes(q) ||
        d.state.toLowerCase().includes(q)
      return mState && mTier && mQuery
    })
  }, [districts, selectedState, tierFilter, search])

  const radarData = useMemo(() => {
    if (!activeDistrict?.factors) return []
    return Object.entries(activeDistrict.factors).map(([k, v]) => ({
      factor: FACTOR_LABELS[k] || k,
      score: v,
    }))
  }, [activeDistrict])

  const lowCount = districts.filter((d) => d.tier === 'Low').length
  const modCount = districts.filter((d) => d.tier === 'Moderate').length
  const highCount = districts.filter((d) => d.tier === 'High').length

  return (
    <div className="space-y-6 animate-slide-up">
      {/* Summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card p-4">
          <p className="text-xs font-medium text-slate-500">NER Mean Accessibility</p>
          <p className="text-2xl font-bold text-[#155EEF] mt-1">{data?.average_score ?? '—'}<span className="text-sm text-slate-500">/100</span></p>
          <p className="text-[11px] text-slate-500 mt-1">Multi-factor regional index</p>
        </div>
        <div className="glass-card p-4">
          <p className="text-xs font-medium text-slate-500">High Connectivity Hubs</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{highCount}</p>
          <p className="text-[11px] text-slate-500 mt-1">Score ≥ 70/100</p>
        </div>
        <div className="glass-card p-4">
          <p className="text-xs font-medium text-slate-500">Moderate / Weather-Sensitive</p>
          <p className="text-2xl font-bold text-amber-600 mt-1">{modCount}</p>
          <p className="text-[11px] text-slate-500 mt-1">Score 48–69/100</p>
        </div>
        <div className="glass-card p-4">
          <p className="text-xs font-medium text-slate-500">Low Accessibility Zones</p>
          <p className="text-2xl font-bold text-red-600 mt-1">{lowCount}</p>
          <p className="text-[11px] text-slate-500 mt-1">Priority infrastructure focus</p>
        </div>
      </div>

      {/* Filters */}
      <div className="glass-card p-4 flex flex-wrap items-center gap-3 justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search district or hub..."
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
                {st === 'All' ? 'All 8 States' : st}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          {['All', 'Low', 'Moderate', 'High'].map((tier) => (
            <button
              key={tier}
              onClick={() => setTierFilter(tier)}
              className={clsx(
                'px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors',
                tierFilter === tier
                  ? 'bg-[#155EEF] text-white border-[#155EEF]'
                  : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
              )}
            >
              {tier === 'All' ? 'All Tiers' : `${tier} Tier`}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* District cards grid */}
        <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4 content-start">
          {isLoading
            ? [...Array(6)].map((_, i) => <div key={i} className="h-44 rounded-2xl shimmer" />)
            : filtered.map((d) => {
                const selected = activeDistrict?.district === d.district
                return (
                  <button
                    key={d.district}
                    onClick={() => setActiveDistrict(d)}
                    className={clsx(
                      'text-left glass-card p-4 transition-all border flex flex-col justify-between gap-3',
                      selected
                        ? 'border-[#155EEF] ring-2 ring-blue-500/15 bg-blue-50/25'
                        : 'border-slate-200 hover:border-blue-300'
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span
                          className={clsx(
                            'stat-badge border text-[10px]',
                            d.tier === 'High' ? 'risk-low' : d.tier === 'Moderate' ? 'risk-medium' : 'risk-high'
                          )}
                        >
                          {d.ml_cluster}
                        </span>
                        <h3 className="text-sm font-bold text-slate-950 mt-2 truncate">
                          {d.district} <span className="text-slate-500 font-normal">({d.hub_name})</span>
                        </h3>
                        <p className="text-xs text-slate-600">
                          {d.state} · {d.elevation_m}m · {d.alt_route_redundancy} alt corridor(s)
                        </p>
                      </div>
                      <ScoreRing score={d.accessibility_score} size={58} strokeWidth={6} />
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 text-[11px]">
                      <div>
                        <p className="text-slate-500">Hub ETA</p>
                        <p className="font-bold text-slate-900">{Math.round((d.nearest_hub_time_min / 60) * 10) / 10}h</p>
                      </div>
                      <div>
                        <p className="text-slate-500">Paved</p>
                        <p className="font-bold text-slate-900">{d.paved_ratio}%</p>
                      </div>
                      <div>
                        <p className="text-slate-500">Monsoon Out</p>
                        <p className="font-bold text-amber-700">{d.monsoon_disruption_days}d/yr</p>
                      </div>
                    </div>
                  </button>
                )
              })}
        </div>

        {/* Right Inspector + Policy Simulator */}
        {activeDistrict && (
          <div className="space-y-4">
            <div className="glass-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-[#155EEF] font-semibold flex items-center gap-1">
                    <Compass size={13} /> 6-Pillar Accessibility Profile
                  </p>
                  <h3 className="text-lg font-bold text-slate-950 mt-0.5">{activeDistrict.district}</h3>
                  <p className="text-xs text-slate-600">{activeDistrict.state}</p>
                </div>
                <ScoreRing score={activeDistrict.accessibility_score} size={66} strokeWidth={7} />
              </div>

              <ResponsiveContainer width="100%" height={210}>
                <RadarChart data={radarData}>
                  <PolarGrid stroke="#cbd5e1" />
                  <PolarAngleAxis dataKey="factor" tick={{ fill: '#334155', fontSize: 10 }} />
                  <Radar dataKey="score" stroke="#155EEF" fill="#155EEF" fillOpacity={0.22} strokeWidth={2.5} />
                  <ChartTooltip contentStyle={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', fontSize: '11px', color: '#0f172a' }} />
                </RadarChart>
              </ResponsiveContainer>

              {/* Key Score Drivers */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Key Accessibility Drivers
                </p>
                {activeDistrict.shap_drivers?.map((drv) => (
                  <div key={drv.feature} className="flex items-center justify-between text-xs bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-lg">
                    <span className="text-slate-800">{drv.label}</span>
                    <span className={clsx('font-mono font-semibold', drv.impact >= 0 ? 'text-emerald-600' : 'text-red-600')}>
                      {drv.impact >= 0 ? `+${drv.impact}` : drv.impact} pts
                    </span>
                  </div>
                ))}
              </div>

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-slate-800">
                <p className="font-bold text-amber-800 flex items-center gap-1 mb-1">
                  <AlertCircle size={13} /> Priority Intervention
                </p>
                {activeDistrict.priority_intervention}
              </div>
            </div>

            {/* Infrastructure Upgrade Simulator */}
            <div className="glass-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-slate-950 flex items-center gap-1.5">
                    <Sliders size={15} className="text-[#155EEF]" />
                    Infrastructure Upgrade Simulator
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Simulate corridor and paving investments
                  </p>
                </div>
                <Sparkles size={16} className="text-[#155EEF]" />
              </div>

              {simMutation.data && (
                <div className="flex items-center justify-between p-3 rounded-xl bg-blue-50 border border-blue-200">
                  <div>
                    <p className="text-[11px] font-medium text-slate-600">Projected Score</p>
                    <p className="text-2xl font-bold text-slate-950">
                      {simMutation.data.projected_score}
                      <span className="text-sm text-emerald-600 ml-2 font-bold">
                        +{simMutation.data.score_gain} pts
                      </span>
                    </p>
                  </div>
                  <span className="stat-badge bg-emerald-100 text-emerald-700 border border-emerald-200">
                    <CheckCircle2 size={11} /> {simMutation.data.new_tier} Tier
                  </span>
                </div>
              )}

              <div className="space-y-3 text-xs">
                <div>
                  <div className="flex justify-between text-slate-700 mb-1">
                    <span className="font-medium">Road Density Expansion</span>
                    <span className="font-mono font-bold text-[#155EEF]">+{densityBoost}%</span>
                  </div>
                  <input type="range" min={0} max={60} value={densityBoost} onChange={(e) => setDensityBoost(Number(e.target.value))} className="w-full accent-[#155EEF]" />
                </div>

                <div>
                  <div className="flex justify-between text-slate-700 mb-1">
                    <span className="font-medium">Target All-Weather Paved Ratio</span>
                    <span className="font-mono font-bold text-[#155EEF]">{pavedTarget}%</span>
                  </div>
                  <input type="range" min={50} max={98} value={pavedTarget} onChange={(e) => setPavedTarget(Number(e.target.value))} className="w-full accent-[#155EEF]" />
                </div>

                <div>
                  <div className="flex justify-between text-slate-700 mb-1">
                    <span className="font-medium">Monsoon Disruption Mitigation</span>
                    <span className="font-mono font-bold text-[#155EEF]">-{monsoonReduction}% days</span>
                  </div>
                  <input type="range" min={0} max={65} value={monsoonReduction} onChange={(e) => setMonsoonReduction(Number(e.target.value))} className="w-full accent-[#155EEF]" />
                </div>

                <div>
                  <div className="flex justify-between text-slate-700 mb-1">
                    <span className="font-medium">Express Hub Travel Reduction</span>
                    <span className="font-mono font-bold text-[#155EEF]">-{hubTimeReduction}% time</span>
                  </div>
                  <input type="range" min={0} max={50} value={hubTimeReduction} onChange={(e) => setHubTimeReduction(Number(e.target.value))} className="w-full accent-[#155EEF]" />
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-slate-700 font-medium flex items-center gap-1">
                    <GitBranch size={12} /> New Alternative Link Roads
                  </span>
                  <div className="flex gap-1">
                    {[0, 1, 2].map((v) => (
                      <button
                        key={v}
                        onClick={() => setExtraAltRoutes(v)}
                        className={clsx(
                          'px-2.5 py-1 rounded-lg border font-mono font-semibold',
                          extraAltRoutes === v
                            ? 'bg-[#155EEF] text-white border-[#155EEF]'
                            : 'bg-white text-slate-700 border-slate-300'
                        )}
                      >
                        +{v}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
