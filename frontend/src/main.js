import { createApp } from 'vue';
 // import Vue from 'vue'
 // import VueMeta from 'vue-meta'
import App from './app.vue';
import axios from './axios.js';
import router from './components/router/router.js';
import './assets/tailwind.css'

const app = createApp(App)
app.config.globalProperties.$axios = axios;

// Vue.use(VueMeta)

app.use(router);

app.mount('#app');
