import { reactive } from 'vue'

export const authState = reactive({
  accessToken: null,
  isAuthenticated: false,
})
