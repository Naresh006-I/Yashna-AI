import api from './api'

export const routeService = {
  async getNodes() {
    return api.get('/routes/nodes')
  },

  async optimize(origin, destination, options = {}) {
    return api.post('/routes/optimize', { origin, destination, ...options })
  },

  async optimizeVRP(depot, stops, scenario = 'normal') {
    return api.post('/routes/vrp', { depot, stops, scenario })
  },

  async getRoutes(scenario = 'normal') {
    return api.get('/routes', { params: { scenario } })
  },

  async getRouteById(id, scenario = 'normal') {
    return api.get(`/routes/${id}`, { params: { scenario } })
  },

  async getAlternativeRoutes(routeId, scenario = 'normal') {
    return api.get(`/routes/${routeId}/alternatives`, { params: { scenario } })
  },
}
