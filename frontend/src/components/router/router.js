import { createRouter, createWebHistory } from 'vue-router'
import Home from '../pages/homepage.vue'
import Register from '../pages/loginregister/register.vue'
import Login from '../pages/loginregister/login.vue'
import Dashboard from '../pages/dashboard/medrium.vue'
import Write from '../pages/article/write.vue'

import { refreshToken, logout } from '../store/auth.js'
import { authState } from '../store/auth-state.js' 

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
    meta: { guestOnly: false } // Hanya untuk user yang belum login
  },
  {
    path: '/login',
    name: 'login',
    component: Login,
    meta: { guestOnly: false } // Hanya untuk user yang belum login
  },
  {
    path: '/medrium',
    name: 'dashboard',
    component: Dashboard,
    meta: { requiresAuth: true } // Halaman yang membutuhkan autentikasi
  },
  {
    path: '/write',
    name: 'write',
    component: Write,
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
  if (to.meta.requiresAuth) {
    if (authState.isAuthenticated) {
      return next()
    }
    try {
      await refreshToken()
      return next()
    } catch (error) {
      logout()
      return next({ name: 'login', query: { redirect: to.fullPath } })
    }
  }
  return next()
})


export default router;
