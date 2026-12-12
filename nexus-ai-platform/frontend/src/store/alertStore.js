import { create } from 'zustand'
import { alertService } from '../services/alertService'

export const useAlertStore = create((set, get) => ({
  alerts: [],
  filter: 'all',
  loading: false,
  initialized: false,

  setFilter: (filter) => set({ filter }),

  fetchAlerts: async () => {
    set({ loading: true })
    try {
      const res = await alertService.getAlerts(false)
      set({ alerts: res.alerts || [], loading: false, initialized: true })
    } catch {
      set({ loading: false, initialized: true })
    }
  },

  getFilteredAlerts: () => {
    const { alerts, filter } = get()
    if (filter === 'all') return alerts
    return alerts.filter((a) => a.severity === filter)
  },

  addAlert: async (payload) => {
    const created = await alertService.createAlert(payload)
    set((state) => ({ alerts: [created, ...state.alerts] }))
    return created
  },

  resolveAlert: async (id) => {
    await alertService.resolveAlert(id)
    set((state) => ({ alerts: state.alerts.filter((a) => a.id !== id) }))
  },

  resetAlerts: async () => {
    const res = await alertService.resetAlerts()
    set({ alerts: res.alerts || [] })
  },
}))
