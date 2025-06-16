import { createRouter, createWebHistory } from 'vue-router'
import { refreshToken, logout } from '../store/auth.js'
import { authState } from '../store/auth-state.js' 
// Pages
import Home from '../pages/homepage.vue'
import Register from '../pages/loginregister/register.vue'
import Login from '../pages/loginregister/login.vue'
import Dashboard from '../pages/dashboard/medrium.vue'
import Write from '../pages/article/write/write.vue'
import Books from '../pages/article/books/books.vue'
import BookView from '../pages/view/book/book-view.vue'
import Profile from '../pages/profile/profile.vue'
import MyStory from '../pages/view/my-story/my-story.vue'
import EditMyStory from '../pages/view/story-edit/edit-my-story.vue'
// Define application routes
const routes = [
  {
    path: '/',
    name: 'home',
    component: Home,
    meta: { guestOnly: true }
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
  },

  // CREATE
  {
    path: '/create-a/:arcId/chapter/:chapterId',
    name: 'create-a',
    component: Write,
    meta: { requiresAuth: true }
  },
  {
    path: '/create-books',
    name: 'create-books',
    component: Books,
    meta: { requiresAuth: true }
  },

  // EDIT
  {
    path: '/my-story/:bookId/edit',
    name: 'edit-my-story',
    component: EditMyStory,
    meta: { requiresAuth: true }
  },

  // VIEW
  {
    path: '/books/:id/:slug?',
    name: 'book-view',
    component: BookView,
    meta: { requiresAuth: true }
  },

  // PROFILE
  {
    path: '/profile/:userId',
    name: 'profile',
    component: Profile,
    meta: { requiresAuth: true }
  },
  {
    path: '/my-story/:userId',
    name: 'my-story',
    component: MyStory,
    meta: { requiresAuth: true }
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
