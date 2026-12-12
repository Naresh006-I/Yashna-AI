import api from './api'

export const alertService = {
  async getAlerts(includeResolved = false) {
    return api.get('/alerts', { params: { include_resolved: includeResolved } })
  },

  async createAlert(payload) {
    return api.post('/alerts', payload)
  },

  async resolveAlert(id) {
    return api.patch(`/alerts/${id}/resolve`)
  },

  async resetAlerts() {
    return api.post('/alerts/reset')
  },
}
