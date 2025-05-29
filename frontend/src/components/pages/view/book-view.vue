<template>
    <div class="container mx-auto px-4 py-8 max-w-6xl">
      <!-- Loading State -->
      <div v-if="loading" class="text-center py-12">
        <span class="animate-spin inline-block">
          <svg class="h-8 w-8 text-gray-400" fill="none" viewBox="0 0 24 24">
            <path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/>
          </svg>
        </span>
        <p class="mt-2 text-gray-500">Loading book details...</p>
      </div>
  
      <!-- Error State -->
      <div v-else-if="error" class="text-center py-12 text-red-500">
        <p>Error loading book: {{ error }}</p>
        <button @click="fetchBook" class="mt-4 px-4 py-2 bg-gray-100 rounded-md">
          Try Again
        </button>
      </div>
  
      <!-- Content -->
      <div v-else class="flex flex-col md:flex-row gap-8">
        <!-- Cover Column -->
        <div class="w-full md:w-64 flex-shrink-0">
          <div class="bg-gray-50 rounded-lg border border-gray-200 overflow-hidden">
            <img 
              v-if="book.cover" 
              :src="book.cover" 
              alt="Book cover" 
              class="w-full h-auto object-cover aspect-[2/3]"
            >
            <div v-else class="bg-gray-100 aspect-[2/3] flex items-center justify-center">
              <span class="text-gray-400">No cover</span>
            </div>
          </div>
        </div>
  
        <!-- Details Column -->
        <div class="flex-1">
          <h1 class="text-3xl font-bold text-gray-900 mb-2">{{ book.title }}</h1>
          
          <div class="flex items-center text-sm text-gray-500 mb-6">
            <span>By {{ book.author?.name || 'Unknown' }}</span>
            <span class="mx-2">•</span>
            <span>{{ formatDate(book.created_at) }}</span>
          </div>
  
          <!-- Categories & Tags -->
          <div class="flex flex-wrap gap-2 mb-6">
            <span 
              v-for="category in book.categories" 
              :key="category.id"
              class="px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded-full"
            >
              {{ category.name }}
            </span>
            <span 
              v-for="(tag, index) in book.tags" 
              :key="index"
              class="px-2 py-1 bg-gray-100 text-gray-800 text-xs rounded-full"
            >
              {{ tag }}
            </span>
          </div>
  
          <!-- Description -->
          <div class="prose max-w-none mb-8">
            <p class="whitespace-pre-line">{{ book.description }}</p>
          </div>
  
          <!-- Characters Section -->
          <div v-if="book.characters?.length" class="mb-8">
            <h2 class="text-xl font-semibold mb-4">Main Characters</h2>
            <div class="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div 
                v-for="character in book.characters" 
                :key="character.id"
                class="border rounded-lg p-3"
              >
                <div class="flex items-center gap-3">
                  <div class="w-12 h-12 rounded-full bg-gray-100 overflow-hidden">
                    <img 
                      v-if="character.photo" 
                      :src="character.photo" 
                      class="w-full h-full object-cover"
                    >
                  </div>
                  <div>
                    <h3 class="font-medium">{{ character.name }}</h3>
                    <p class="text-sm text-gray-500 line-clamp-2">{{ character.description }}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
  
          <!-- Action Buttons -->
          <div class="flex gap-3 mt-8">
            <button 
              @click="startReading" 
              class="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
            >
              Start Reading
            </button>
            <button 
              @click="toggleFavorite" 
              class="px-6 py-2 border border-gray-300 rounded-md hover:bg-gray-50"
            >
              {{ isFavorite ? 'Remove Favorite' : 'Add Favorite' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </template>
  
  <script setup>
  import { ref, onMounted } from 'vue';
  import { useRoute } from 'vue-router';
  import axios from '../../../axios';
  
  const route = useRoute();
  const bookId = route.params.id;
  
  const book = ref({
    title: '',
    description: '',
    cover: null,
    categories: [],
    tags: [],
    characters: [],
    author: {},
    created_at: ''
  });
  
  const loading = ref(true);
  const error = ref(null);
  const isFavorite = ref(false);
  
  const fetchBook = async () => {
    try {
        loading.value = true;
        error.value = null;
        const response = await axios.get(`/api/books/${bookId}`);
        book.value = response.data.book; // <-- Perbaiki di sini
      
      // Check if book is favorite
      const favResponse = await axios.get(`/api/favorites/check?book_id=${bookId}`);
      isFavorite.value = favResponse.data.is_favorite;
    } catch (err) {
      error.value = err.response?.data?.message || err.message;
    } finally {
      loading.value = false;
    }
  };
  
  const formatDate = (dateString) => {
    const options = { year: 'numeric', month: 'long', day: 'numeric' };
    return new Date(dateString).toLocaleDateString(undefined, options);
  };
  
  const startReading = () => {
    // Implement navigation to first chapter
    console.log('Start reading book', bookId);
  };
  
  const toggleFavorite = async () => {
    try {
      if (isFavorite.value) {
        await axios.delete(`/api/favorites/${bookId}`);
      } else {
        await axios.post('/api/favorites', { book_id: bookId });
      }
      isFavorite.value = !isFavorite.value;
    } catch (err) {
      console.error('Error toggling favorite:', err);
    }
  };
  
  onMounted(() => {
    fetchBook();
  });
  </script>
  
  <style scoped>
  .line-clamp-2 {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  </style>