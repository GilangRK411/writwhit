import axios from 'axios'

// Constants
const API_URL = 'http://localhost:8000/api'
const TOKEN_KEY = 'access_token'
const REFRESH_TOKEN_COOKIE = 'refresh_token'

// Cek apakah token sudah kedaluwarsa (misal: token disimpan dalam bentuk JWT)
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

// Fungsi untuk refresh token
export async function refreshToken() {
  try {
    const response = await axios.post(
      `${API_URL}/refresh`,
      {},
      { 
        withCredentials: true,
        headers: {
          'X-Requested-With': 'XMLHttpRequest'
        }
      }
    )

    const newAccessToken = response.data.session_id
    if (!newAccessToken) {
      throw new Error('Invalid response from server')
    }

    localStorage.setItem('access_token', newAccessToken)
    return newAccessToken
  } catch (error) {
    console.error('Token refresh failed:', error)
    logout()
    throw new Error('Token refresh failed: ' + (error.response?.data?.message || error.message))
  }
}


// Fungsi untuk menghapus token dan logout
export function logout() {
  try {
    localStorage.removeItem(TOKEN_KEY)
    // Set secure and httpOnly flags for cookie removal
    document.cookie = `${REFRESH_TOKEN_COOKIE}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; secure; samesite=strict`
  } catch (error) {
    console.error('Error during logout:', error)
  }
}

// Fungsi untuk mendapatkan access token
export function getAccessToken() {
  return localStorage.getItem(TOKEN_KEY)
}

// Fungsi untuk menyimpan access token
export function setAccessToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token)
  }
}