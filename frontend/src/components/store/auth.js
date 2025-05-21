import axios from '../../axios.js'
import { authState } from './auth-state.js'

export function checkTokenExpiration(token) {
  try {
    if (!token) return true
    const payload = JSON.parse(atob(token.split('.')[1]))
    const expirationTime = payload.exp * 1000
    const currentTime = Date.now()
    return expirationTime < currentTime
  } catch (error) {
    console.error('Error checking token expiration:', error)
    return true
  }
}

export async function refreshToken() {
  try {
    const response = await axios.post('/api/refresh', {}, { withCredentials: true })
    const newAccessToken = response.data.session_id
    authState.accessToken = newAccessToken
    authState.isAuthenticated = true
    return newAccessToken
  } catch (error) {
    authState.accessToken = null
    authState.isAuthenticated = false
    logout()
    throw error
  }
}

export async function logout() {
  try {
    await axios.post('/api/logout', {}, { withCredentials: true });
  } catch (error) {
    console.error('Error during logout:', error);
  }
}