import api from './api'

export const mapService = {
  async getNetwork(scenario = 'normal') {
    return api.get('/map/network', { params: { scenario } })
  },
}
