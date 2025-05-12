import { createApp } from 'vue';
import './style.css';
import App from './app.vue';
import axios from './axios.js';
import router from './router.js';

const app = createApp(App)
app.config.globalProperties.$axios = axios;

app.use(router);

app.mount('#app');
