import { defineStore } from 'pinia'
import axios from '../../axios.js'
import { fetchCsrfToken } from '../../axios.js'

let refreshPromise = null; // Module-scoped variable

export const useAuthStore = defineStore('auth', {
  state: () => ({
    accessToken: null
  }),
  actions: {
    setAccessToken(token) {
      this.accessToken = token
    },
    removeAccessToken() {
      this.accessToken = null
    },
    checkTokenExpiration() {
      try {
        if (!this.accessToken) return true
        const payload = JSON.parse(atob(this.accessToken.split('.')[1]))
        const expirationTime = payload.exp * 1000
        const currentTime = Date.now()
        return expirationTime < currentTime
      } catch (error) {
        return true
      }
    },
    async refreshToken() {
      // If a refresh is already in progress, return the same promise
      if (refreshPromise) return refreshPromise;
      refreshPromise = (async () => {
        try {
          await fetchCsrfToken();
          const response = await axios.post(
            `/api/refresh`,
            {},
            { 
              withCredentials: true
            }
          )
          const newAccessToken = response.data.session_id
          if (!newAccessToken) throw new Error('Invalid response from server')
          this.setAccessToken(newAccessToken)
          return newAccessToken
        } catch (error) {
          this.logout()
          throw new Error('Token refresh failed: ' + (error.response?.data?.message || error.message))
        } finally {
          refreshPromise = null // Reset after completion
        } 
      })();
      return refreshPromise;
    },
    logout() {
      this.removeAccessToken()
      document.cookie = `refresh_token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; secure; samesite=strict`
    }
  } 
})