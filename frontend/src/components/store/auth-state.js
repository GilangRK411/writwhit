import { reactive } from 'vue'

export const authState = reactive({
  accessToken: null,
  isAuthenticated: false,
})

export const userState = reactive({
  user: null,
  isLoading: true,
})
