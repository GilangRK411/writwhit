import { createApp, ref } from 'vue';
import { createPinia } from 'pinia';
import App from './app.vue';
import axios from './axios.js';
import router from './components/router/router.js';
import './assets/tailwind.css';
import { useAuthStore } from './components/store/auth.js';


const app = createApp(App);
const pinia = createPinia();

app.config.globalProperties.$axios = axios;
app.config.globalProperties.$loading = ref(true);

app.use(pinia);
app.use(router);

const authStore = useAuthStore();

(async () => {
  if (!authStore.accessToken) {
    try {
      await authStore.refreshToken();
    } catch (e) {
      // handle error if needed
    }
  }
  app.config.globalProperties.$loading.value = false;
  app.mount('#app');
})();
