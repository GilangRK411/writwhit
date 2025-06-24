<script setup>
import { getCurrentInstance, computed } from 'vue'
import { useRoute } from 'vue-router'

import Header from './components/header.vue'
import Footer from './components/footer.vue'

const { appContext } = getCurrentInstance()
const loading = computed(() => appContext.config.globalProperties.$loading?.value)

const route = useRoute()
const showFooter = computed(() => route.path !== '/write')

// Logika HIDE header
const hideHeader = computed(() => {
  const path = route.path
  const isEditPage = path.includes('/my-story/') && path.includes('/edit')
  const isCreatePage = path.includes('/create-a/') || path.includes('/create-books')
  return isEditPage || isCreatePage
})
</script>

<template>
  <Header v-if="!hideHeader" />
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
