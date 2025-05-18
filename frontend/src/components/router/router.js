import { createRouter, createWebHistory } from 'vue-router'
import Home from '../pages/homepage.vue'
import Register from '../pages/loginregister/register.vue'
import Login from '../pages/loginregister/login.vue'
import Dashboard from '../pages/dashboard/medrium.vue'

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
    try {
      // Try to check authentication by calling a protected endpoint
      // If the user is not authenticated, this will throw
      await refreshToken(); // This will refresh the token if possible, or throw if not
      return next();
    } catch (error) {
      logout();
      return next({ name: 'login', query: { redirect: to.fullPath } });
    }
  }
  return next();
});

export default router;
