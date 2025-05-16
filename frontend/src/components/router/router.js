import { createRouter, createWebHistory } from 'vue-router'
import Home from '../pages/homepage.vue'
import Register from '../pages/loginregister/register.vue'
import Login from '../pages/loginregister/login.vue'
import Dashboard from '../pages/dashboard/medrium.vue'

import { useAuthStore } from '../store/auth'
import { getActivePinia } from 'pinia'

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
    meta: { guestOnly: true } 
  },
  {
    path: '/login',
    name: 'login',
    component: Login,
    meta: { guestOnly: true }
  },
  {
    path: '/medrium',
    name: 'dashboard',
    component: Dashboard,
    meta: { requiresAuth: true } 
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

// Global navigation guard
router.beforeEach(async (to, from, next) => {
  if (!getActivePinia()) return next()
  const authStore = useAuthStore()
  if (to.meta.requiresAuth && !authStore.accessToken) {
    try {
      await authStore.refreshToken()
      if (authStore.accessToken) {
        return next()
      }
    } catch (e) {
      authStore.logout()
      return next({ name: 'login', query: { redirect: to.fullPath } })
    }
  }
  return next()
})

export default router
