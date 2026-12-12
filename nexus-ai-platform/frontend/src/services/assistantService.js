import api from './api'

export const assistantService = {
  async chat(message, history = []) {
    return api.post('/assistant/chat', { message, history })
  },

  async getSuggestions() {
    return api.get('/assistant/suggestions')
  },
}
