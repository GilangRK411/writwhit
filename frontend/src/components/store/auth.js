import axios from '../../axios.js'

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
      `/api/refresh`,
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

    return newAccessToken
  } catch (error) {
    console.error('Token refresh failed:', error)
    logout()
    throw new Error('Token refresh failed: ' + (error.response?.data?.message || error.message))
  }
}

export async function logout() {
  try {
    await axios.post('/api/logout', {}, { withCredentials: true });
  } catch (error) {
    console.error('Error during logout:', error);
  }
}