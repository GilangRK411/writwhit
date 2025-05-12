import { createRouter, createWebHistory } from 'vue-router'
import Home from '../pages/homepage.vue'
import Register from '../pages/loginregister/register.vue'
import Login from '../pages/loginregister/login.vue'
import Dashboard from '../pages/dashboard/dashboard.vue'

import { checkTokenExpiration, refreshToken, logout } from '../store/auth.js'

// Define application routes
const routes = [
  {
    path: '/',
    name: 'home',
    component: Home
  },
  {
    path: '/register',
    name: 'register',
    component: Register,
    meta: { guestOnly: true } // Hanya untuk user yang belum login
  },
  {
    path: '/login',
    name: 'login',
    component: Login,
    meta: { guestOnly: true } // Hanya untuk user yang belum login
  },
  {
    path: '/dashboard',
    name: 'dashboard',
    component: Dashboard,
    meta: { requiresAuth: true } // Halaman yang membutuhkan autentikasi
  }
]

// Create router instance with web history mode
const router = createRouter({
  history: createWebHistory(),
  routes
})

// Global navigation guard
router.beforeEach(async (to, from, next) => {
  const isAuthenticated = localStorage.getItem('access_token')

  // Handle guest-only routes (login/register)
  if (to.meta.guestOnly && isAuthenticated) {
    return next({ name: 'dashboard' })
  }

  // Handle protected routes
  if (to.meta.requiresAuth) {
    if (!isAuthenticated) {
      return next({ name: 'login' })
    }

    try {
      const tokenExpiration = checkTokenExpiration(isAuthenticated)
      
      if (tokenExpiration) {
        const newToken = await refreshToken()
        if (!newToken) {
          throw new Error('Failed to refresh token')
        }
      }
      return next()
    } catch (error) {
      console.error('Authentication error:', error)
      logout()
      return next({ 
        name: 'login',
        query: { redirect: to.fullPath } // Simpan URL tujuan untuk redirect setelah login
      })
    }
  }

  // Allow access to public routes
  return next()
})

export default router
