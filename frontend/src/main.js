import { createApp } from 'vue';
import './style.css';
import App from './app.vue';
import axios from './axios.js';
import router from './components/router/router.js';
import './assets/tailwind.css'

const app = createApp(App)
app.config.globalProperties.$axios = axios;

app.use(router);

app.mount('#app');
