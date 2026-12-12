import React, { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle, Plus, RotateCcw, ShieldAlert, X, Zap, Info
} from 'lucide-react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import AlertCard from '../components/ui/AlertCard'
import { useAlertStore } from '../store/alertStore'
import { routeService } from '../services/routeService'

export default function Alerts() {
  const queryClient = useQueryClient()
  const { alerts, filter, setFilter, addAlert, resolveAlert, resetAlerts } = useAlertStore()
  const [typeFilter, setTypeFilter] = useState('all')
  const [modalOpen, setModalOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const { data: routesData } = useQuery({
    queryKey: ['corridors-list'],
    queryFn: () => routeService.getRoutes('normal'),
  })
  const corridors = routesData?.routes || []

  const [form, setForm] = useState({
    edge_id: 'E15',
    severity: 'critical',
    type: 'landslide',
    title: '',
    description: '',
    location: 'Bomdila, Arunachal Pradesh',
    state: 'Arunachal Pradesh',
    delay_minutes: 120,
    blocked: true,
    recommendation: 'Divert convoy via Tezpur staging depot and hold until clearance.',
  })

  const filtered = useMemo(() => {
    return alerts.filter((a) => {
      const mSev = filter === 'all' || a.severity === filter
      const mType = typeFilter === 'all' || a.type === typeFilter
      return mSev && mType
    })
  }, [alerts, filter, typeFilter])

  const critCount = alerts.filter((a) => a.severity === 'critical').length
  const warnCount = alerts.filter((a) => a.severity === 'warning').length
  const blockedCount = alerts.filter((a) => a.blocked).length

  const handleEdgeChange = (edgeId) => {
    const edge = corridors.find((c) => c.id === edgeId)
    if (edge) {
      setForm((prev) => ({
        ...prev,
        edge_id: edgeId,
        location: `${edge.target_name}, ${edge.target_state}`,
        state: edge.target_state,
      }))
    } else {
      setForm((prev) => ({ ...prev, edge_id: '' }))
    }
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!form.title.trim() || !form.description.trim()) {
      toast.error('Provide both a title and incident description.')
      return
    }
    setSubmitting(true)
    try {
      await addAlert(form)
      await queryClient.invalidateQueries()
      toast.success('Disruption logged — corridor routes updated')
      setModalOpen(false)
      setForm((prev) => ({ ...prev, title: '', description: '' }))
    } catch (err) {
      toast.error(err.message || 'Failed to create alert')
    } finally {
      setSubmitting(false)
    }
  }

  const handleResolve = async (id) => {
    try {
      await resolveAlert(id)
      await queryClient.invalidateQueries()
      toast.success('Disruption marked resolved — corridor reopened')
    } catch (err) {
      toast.error(err.message || 'Failed to resolve alert')
    }
  }

  const handleReset = async () => {
    try {
      await resetAlerts()
      await queryClient.invalidateQueries()
      toast.success('Disruption feed restored to baseline telemetry')
    } catch (err) {
      toast.error(err.message || 'Failed to reset alerts')
    }
  }

  return (
    <div className="space-y-6 animate-slide-up">
      {/* Header & actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-950">Real-Time Disruption Command</h2>
          <p className="text-xs text-slate-600 mt-1">
            Live incident feed dynamically recalculating corridor safety & transit ETAs
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button onClick={handleReset} className="btn-secondary text-xs py-2 px-3.5">
            <RotateCcw size={13} /> Reset Baseline
          </button>
          <button onClick={() => setModalOpen(true)} className="btn-primary text-xs py-2 px-4">
            <Plus size={14} /> Report / Simulate Disruption
          </button>
        </div>
      </div>

      {/* KPI summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card p-4">
          <p className="text-xs font-medium text-slate-500">Active Advisories</p>
          <p className="text-2xl font-bold text-slate-950 mt-1">{alerts.length}</p>
        </div>
        <div className="glass-card p-4 border-red-200 bg-red-50/40">
          <p className="text-xs font-semibold text-red-700 flex items-center gap-1"><Zap size={12} /> Critical Alerts</p>
          <p className="text-2xl font-bold text-red-700 mt-1">{critCount}</p>
        </div>
        <div className="glass-card p-4 border-amber-200 bg-amber-50/40">
          <p className="text-xs font-semibold text-amber-800 flex items-center gap-1"><AlertTriangle size={12} /> Warnings</p>
          <p className="text-2xl font-bold text-amber-800 mt-1">{warnCount}</p>
        </div>
        <div className="glass-card p-4">
          <p className="text-xs font-medium text-slate-500 flex items-center gap-1"><ShieldAlert size={12} /> Blocked Corridors</p>
          <p className="text-2xl font-bold text-slate-950 mt-1">{blockedCount}</p>
        </div>
      </div>

      {/* Filter bar */}
      <div className="glass-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            { id: 'all', label: 'All Severities' },
            { id: 'critical', label: 'Critical' },
            { id: 'warning', label: 'Warning' },
            { id: 'info', label: 'Info' },
          ].map((s) => (
            <button
              key={s.id}
              onClick={() => setFilter(s.id)}
              className={clsx(
                'px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors',
                filter === s.id
                  ? 'bg-[#155EEF] text-white border-[#155EEF]'
                  : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
              )}
            >
              {s.label}
            </button>
          ))}
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-[#155EEF]"
        >
          <option value="all">All Hazard Types</option>
          <option value="landslide">Landslide</option>
          <option value="flood">Flash Flood</option>
          <option value="weather">Severe Weather / Fog</option>
          <option value="construction">Road Works</option>
          <option value="checkpoint">Border Checkpoint</option>
          <option value="logistics">Fuel / Depot Disruption</option>
        </select>
      </div>

      {/* Alerts Grid */}
      {filtered.length === 0 ? (
        <div className="glass-card p-10 text-center text-slate-500 text-sm">
          <Info className="mx-auto mb-2 text-[#155EEF]" size={24} />
          No active alerts match your current filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((alert) => (
            <AlertCard key={alert.id} alert={alert} onResolve={handleResolve} />
          ))}
        </div>
      )}

      {/* Report / Simulate Disruption Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-950">Simulate / Report Corridor Disruption</h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Affected Highway Corridor</label>
                <select
                  value={form.edge_id}
                  onChange={(e) => handleEdgeChange(e.target.value)}
                  className="select-field py-2 text-xs"
                >
                  {corridors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.id}: {c.source_name} ↔ {c.target_name} ({c.highway})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Severity</label>
                  <select
                    value={form.severity}
                    onChange={(e) => setForm({ ...form, severity: e.target.value })}
                    className="select-field py-2 text-xs"
                  >
                    <option value="critical">Critical</option>
                    <option value="warning">Warning</option>
                    <option value="info">Info</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Hazard Type</label>
                  <select
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                    className="select-field py-2 text-xs"
                  >
                    <option value="landslide">Landslide</option>
                    <option value="flood">Flash Flood</option>
                    <option value="weather">Severe Weather</option>
                    <option value="construction">Road Works</option>
                    <option value="checkpoint">Checkpoint</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Alert Headline</label>
                <input
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Mudslide Blocking NH-13 Near Bomdila"
                  className="input-field py-2 text-xs"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Situation Description</label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  rows={2}
                  placeholder="Describe lane impact, weather trigger, and affected vehicles..."
                  className="input-field py-2 text-xs"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Expected Delay (min)</label>
                  <input
                    type="number"
                    min={0}
                    max={600}
                    value={form.delay_minutes}
                    onChange={(e) => setForm({ ...form, delay_minutes: Number(e.target.value) })}
                    className="input-field py-2 text-xs"
                  />
                </div>
                <label className="flex items-center gap-2 font-medium text-slate-800 pt-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.blocked}
                    onChange={(e) => setForm({ ...form, blocked: e.target.checked })}
                    className="rounded border-slate-300 text-red-600"
                  />
                  Full Corridor Blockage
                </label>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Dispatch Recommendation</label>
                <input
                  value={form.recommendation}
                  onChange={(e) => setForm({ ...form, recommendation: e.target.value })}
                  className="input-field py-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary text-xs py-2">
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="btn-primary text-xs py-2">
                  {submitting ? 'Updating Network...' : 'Publish & Recompute Routes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
