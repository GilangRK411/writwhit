<template>
    <div class="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
      <div class="bg-white rounded-lg shadow-lg p-6 w-full max-w-md">
        <h2 class="text-lg font-bold mb-4">Select Category</h2>
        <div v-if="loading" class="mb-2">Loading...</div>
        <div v-else>
          <div class="flex flex-wrap gap-2 mb-4">
            <button
              v-for="cat in categories"
              :key="cat.id"
              @click="toggleCategory(cat.id)"
              :class="[
                'px-3 py-1 rounded border',
                selectedCategories.includes(cat.id)
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-gray-100 border-gray-300'
              ]"
            >
              {{ cat.name }}
            </button>
          </div>
          <div v-if="error" class="text-red-500 mb-2">{{ error }}</div>
          <div class="flex justify-end gap-2">
            <button @click="$emit('close')" class="px-4 py-2 rounded bg-gray-200">Cancel</button>
            <button
              @click="submit"
              class="px-4 py-2 rounded bg-blue-600 text-white"
              :disabled="selectedCategories.length === 0"
            >
              Submit
            </button>
          </div>
        </div>
      </div>
    </div>
  </template>
  
  <script>
  import useCategory from './extensions/use-category.js'
  import { ref, onMounted } from 'vue'

  export default {
    props: {
      show: Boolean,
    },
    emits: ['close', 'submit'],
    setup(props, { emit }) {
      
      const { 
        categories, 
        loading, 
        error, 
        fetchCategories,
        selectedCategories
      } = useCategory()
  
      onMounted(async () => {
        try {
          await fetchCategories()
        } catch (err) {
          console.error("Gagal memuat kategori:", err)
          // Tampilkan pesan error ke user
        }
      })
  
      const toggleCategory = (id) => {
        const idx = selectedCategories.value.indexOf(id)
        if (idx === -1) selectedCategories.value.push(id)
        else selectedCategories.value.splice(idx, 1)
      }

      const submit = () => {
        console.log('Submitting categories:', selectedCategories.value)
        const selected = categories.value.filter(cat => selectedCategories.value.includes(cat.id))
        emit('submit', selected)
        emit('close') // Tambahkan ini untuk menutup modal setelah submit
      }
  
      return {
        categories,
        loading,
        error,
        selectedCategories,
        toggleCategory,
        submit,
      }
    }
  }
  </script>