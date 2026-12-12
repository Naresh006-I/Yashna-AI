import api from './api'

export const accessibilityService = {
  async getScores(state) {
    return api.get('/accessibility/scores', { params: state && state !== 'All' ? { state } : {} })
  },

  async getDistrictScore(district) {
    return api.get(`/accessibility/scores/${encodeURIComponent(district)}`)
  },

  async getLowAccessibilityZones(threshold = 52) {
    return api.get('/accessibility/low-zones', { params: { threshold } })
  },

  async simulateUpgrade(payload) {
    return api.post('/accessibility/simulate', payload)
  },
}
