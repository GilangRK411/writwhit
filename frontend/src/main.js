import { createApp } from 'vue';
import App from './app.vue';
import router from './components/router/router.js';
import './assets/tailwind.css'
import axios, { fetchCsrfToken } from './axios.js';
import { refreshToken } from './components/store/auth.js'; 

const app = createApp(App)
app.config.globalProperties.$axios = axios;

async function bootstrap() {
  try {
    await fetchCsrfToken();  
    await refreshToken();   
  } catch (error) {
    console.warn('Refresh token gagal:', error);
  }
  app.use(router);
  app.mount('#app');
}

bootstrap();
