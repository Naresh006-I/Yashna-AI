import api from './api'

export const analyticsService = {
  async getDashboardStats(scenario = 'normal') {
    return api.get('/analytics/dashboard', { params: { scenario } })
  },

  async getRouteEfficiencyTrend(scenario = 'normal') {
    return api.get('/analytics/route-efficiency', { params: { scenario } })
  },

  async getDisruptionTrend() {
    return api.get('/analytics/disruptions')
  },

  async getRegionalConnectivity() {
    return api.get('/analytics/connectivity')
  },

  async getModelDiagnostics() {
    return api.get('/analytics/models')
  },
}
