<script setup>
import { getCurrentInstance, computed } from 'vue'
import { useRoute } from 'vue-router'

import Header from './components/header.vue'
import Footer from './components/footer.vue'

const { appContext } = getCurrentInstance()
const loading = computed(() => appContext.config.globalProperties.$loading?.value)

const route = useRoute()
const showFooter = computed(() => route.path !== '/write')
</script>

<template>
  <Header />
  <div v-if="loading" class="global-loading">
    Loading...
  </div>
  <div v-else>
    <router-view />
    <Footer v-if="showFooter" />
  </div>
</template>

<style>
.global-loading {
  text-align: center;
  margin-top: 100px;
  font-size: 2rem;
}
</style>
