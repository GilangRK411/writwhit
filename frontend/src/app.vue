<script setup>
import { getCurrentInstance, computed } from 'vue'

import Header from './components/header.vue'
// import Footer from './components/footer.vue'

const { appContext } = getCurrentInstance()
const loading = computed(() => appContext.config.globalProperties.$loading?.value)
</script>

<template>
  <Header />
  <div v-if="loading" class="global-loading">
    Loading...
  </div>
  <div v-else>
    <router-view />
    <Footer />
  </div>
</template>

<style>
.global-loading {
  text-align: center;
  margin-top: 100px;
  font-size: 2rem;
}
</style>
