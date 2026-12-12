import { create } from 'zustand'

export const useRouteStore = create((set) => ({
  origin: 'Guwahati',
  destination: 'Tawang',
  mode: 'balanced',
  scenario: 'normal',
  avoidDisruptions: true,
  selectedRoute: null,
  routes: [],
  loading: false,
  error: null,

  setOrigin: (origin) => set({ origin }),
  setDestination: (destination) => set({ destination }),
  setMode: (mode) => set({ mode }),
  setScenario: (scenario) => set({ scenario }),
  setAvoidDisruptions: (avoidDisruptions) => set({ avoidDisruptions }),
  setRoutes: (routes) => set({ routes }),
  setSelectedRoute: (route) => set({ selectedRoute: route }),
  setLoading: (loading) => set({ loading }),
  setError: (error) => set({ error }),
  reset: () =>
    set({
      origin: 'Guwahati',
      destination: 'Tawang',
      mode: 'balanced',
      scenario: 'normal',
      avoidDisruptions: true,
      routes: [],
      selectedRoute: null,
      error: null,
    }),
}))
