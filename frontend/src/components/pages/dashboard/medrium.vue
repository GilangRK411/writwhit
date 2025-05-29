<template>
  <div class="min-h-screen font-poppins bg-gray-100">
    <!-- Header -->
    <header class="bg-white shadow-sm">
      <div class="container mx-auto px-4 py-3 flex items-center justify-between">
        <div class="flex items-center space-x-8">
          <nav class="hidden md:flex space-x-6">
            <router-link to="/" class="text-gray-800 hover:text-blue-700 font-medium">Home</router-link>
            <router-link to="/library" class="text-gray-800 hover:text-blue-700 font-medium">Library</router-link>
            <router-link to="/discover" class="text-gray-800 hover:text-blue-700 font-medium">Discover</router-link>
            <router-link to="/community" class="text-gray-800 hover:text-blue-700 font-medium">Community</router-link>
          </nav>
        </div>
        <div class="flex items-center space-x-4">
          <button class="p-2 text-gray-600 hover:text-blue-700">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </button>
        </div>
      </div>
    </header>

    <!-- Main Content -->
    <main class="container mx-auto px-4 py-6 flex flex-col md:flex-row gap-6">
      <!-- Left Sidebar - Categories (Wattpad Style) -->
      <aside class="w-full md:w-60 flex-shrink-0 space-y-6">
        <div class="bg-white rounded-lg shadow-sm p-4">
          <h3 class="font-semibold text-lg mb-4 text-gray-800">Categories</h3>
          <ul class="space-y-2">
            <li v-for="category in categories" :key="category.id">
              <router-link 
                :to="`/category/${category.id}/${slugify(category.name)}`"
                class="flex items-center justify-between py-2 px-2 rounded hover:bg-gray-100 text-gray-700 hover:text-blue-700"
              >
                <span>{{ category.name }}</span>
              </router-link>
            </li>
          </ul>
        </div>
      </aside>

      <!-- Center Content -->
      <section class="flex-1">
        <!-- Loading State -->
        <div v-if="loading" class="text-center py-8">
          <div class="inline-block animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-700"></div>
          <p class="mt-2 text-gray-600">Memuat buku...</p>
        </div>

        <!-- Error State -->
        <div v-if="error" class="bg-red-50 border-l-4 border-red-500 p-4 mb-6">
          <div class="flex items-center">
            <div class="flex-shrink-0">
              <svg class="h-5 w-5 text-red-500" fill="currentColor" viewBox="0 0 20 20">
                <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd"/>
              </svg>
            </div>
            <div class="ml-3">
              <p class="text-sm text-red-700">{{ error }}</p>
              <button @click="fetchData" class="mt-1 text-sm text-red-600 hover:text-red-500 font-medium">
                Coba lagi
              </button>
            </div>
          </div>
        </div>

        <!-- Buku Grid -->
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          <div 
            v-for="book in books" 
            :key="book.id"
            class="bg-white rounded-xl shadow-md hover:shadow-lg transition-all overflow-hidden group"
          >
            <!-- Cover with subtle hover effect -->
            <div class="relative h-64 bg-gray-100 overflow-hidden">
              <img
                :src="book.photos?.[0]?.path 
                    ? `https://medriumstorage.blob.core.windows.net/article-photos/${book.photos[0].path}` 
                    : 'https://via.placeholder.com/300x450?text=No+Cover'"
                :alt="book.title"
                class="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <!-- Floating rating badge -->
              <div class="absolute top-3 right-3 bg-white bg-opacity-90 rounded-full p-2 shadow-sm flex items-center">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
                  <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                </svg>
                <span class="text-xs font-medium ml-0.5">{{ book.rating || 0 }}</span>
              </div>
            </div>

            <!-- Minimalist info section -->
            <div class="p-4 space-y-3">
              <!-- Title with line clamp for 2 lines -->
              <h3 class="text-lg font-bold text-gray-900 line-clamp-2 leading-tight">{{ book.title }}</h3>
              
              <!-- Stats row -->
              <div class="flex justify-between items-center text-sm">
                <!-- Reads count -->
                <div class="flex items-center text-gray-600">
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                  <span>{{ formatReadCount(book.total_read || 0) }}</span>
                </div>
                
                <!-- Rating stars -->
                <div class="flex items-center">
                  <div class="flex text-yellow-400">
                    <svg v-for="i in Math.min(5, Math.floor(book.rating || 0))" :key="i" xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                      <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                    </svg>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Right Sidebar -->
      <aside class="w-full md:w-72 flex-shrink-0 space-y-6">
        <!-- Recommended Authors -->
        <div class="bg-white rounded-lg shadow-sm p-4">
          <h3 class="font-semibold text-lg mb-4 text-gray-800">Top Authors</h3>
          <ul class="space-y-4">
            <li v-for="author in authors" :key="author.id" class="flex items-center">
              <div class="w-10 h-10 rounded-full bg-gray-200 overflow-hidden mr-3">
                <img :src="author.photo || 'https://via.placeholder.com/40x40?text=U'" :alt="author.name" class="w-full h-full object-cover">
              </div>
              <div class="flex-1">
                <h4 class="font-medium">{{ author.name }}</h4>
                <p class="text-xs text-gray-500">{{ author.total_followers }} followers</p>
              </div>
              <button class="text-xs bg-blue-100 text-blue-700 px-3 py-1 rounded-full hover:bg-blue-200">
                Follow
              </button>
            </li>
          </ul>
        </div>

        <!-- Trending Tags -->
        <div class="bg-white rounded-lg shadow-sm p-4">
          <h3 class="font-semibold text-lg mb-4 text-gray-800">Trending Tags</h3>
          <div class="flex flex-wrap gap-2">
            <router-link 
              v-for="tag in tags" 
              :key="tag.id" 
              :to="`/tags/${tag.id}/${slugify(tag.name)}`"
              @click.native="handleTagClick(tag.id)"
              class="text-xs bg-gray-100 hover:bg-blue-100 text-gray-800 hover:text-blue-800 px-3 py-1 rounded-full"
            >
              #{{ tag.name }} ({{ tag.click_count }})
            </router-link>
          </div>
        </div>

        <!-- Footer Links -->
        <div class="text-xs text-gray-500 space-y-2">
          <div class="flex flex-wrap gap-4">
            <a href="#" class="hover:text-blue-700">About</a>
            <a href="#" class="hover:text-blue-700">Help</a>
            <a href="#" class="hover:text-blue-700">Terms</a>
            <a href="#" class="hover:text-blue-700">Privacy</a>
            <a href="#" class="hover:text-blue-700">Cookies</a>
          </div>
          <p>© 2023 Medrium. All rights reserved.</p>
        </div>
      </aside>
    </main>
  </div>
</template>

<script>
import axios from '../../../axios';
import { debounce } from 'lodash';

export default {
  name: "WattpadStyleLayout",
  data() {
    return {
      books: [],
      categories: [],
      tags: [],
      authors: [],
      loading: true,
      error: null,
    }
  },
  methods: {
    async fetchData() {
      this.loading = true;
      this.error = null;
      
      try {
        const [booksRes, categoriesRes, tagsRes, authorsRes] = await Promise.all([
          axios.get('api/books'),
          axios.get('api/books/category/popular'),
          axios.get('api/books/tags'),
          axios.get('api/top-authors'),
        ]);

        let booksData = booksRes.data.books;
        if (Array.isArray(booksData)) {
          this.books = booksData;
        } else if (booksData && Array.isArray(booksData.data)) {
          this.books = booksData.data;
        } else if (booksData && typeof booksData === 'object') {
          this.books = Object.values(booksData);
        } else {
          this.books = [];
        }

        this.categories = categoriesRes.data.data;
        this.tags = tagsRes.data.data;
        this.authors = authorsRes.data;

      } catch (error) {
        this.error = error?.response?.data?.message || error?.message || 'Terjadi kesalahan.';
      } finally {
        this.loading = false;
      }
    },
    handleTagClick: debounce(async function(tagId) {
      try {
        // Kirim request ke backend untuk increment click_count
        await axios.post(`/api/books/tags/${tagId}/click`);

        // Optional: Update data trending tags secara real-time
        this.fetchTrendingTags();
      } catch (error) {
        console.error('Gagal merekam klik tag:', error);
      }
    }, 500),
    slugify(text) {
      if (!text) return '';
      return text.toString().toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/[^\w\-]+/g, '')
        .replace(/\-\-+/g, '-')
        .replace(/^-+/, '')
        .replace(/-+$/, '');
    },
    formatDate(dateStr) {
      if (!dateStr) return 'Unknown';
      const d = new Date(dateStr);
      return isNaN(d.getTime()) 
        ? 'Invalid date' 
        : d.toLocaleDateString('en-US', {
            year: 'numeric', month: 'short', day: 'numeric'
          });
    },
    formatReadCount(count) {
      if (count >= 1000000) {
        return (count / 1000000).toFixed(1) + 'M';
      }
      if (count >= 1000) {
        return (count / 1000).toFixed(1) + 'K';
      }
      return count;
    }
  },
  created() {
    this.fetchData();
  }
}
</script>

<style scoped>
@import './medrium.css';

/* Custom Wattpad-like styling */
.router-link-active {
  @apply text-blue-700 font-semibold;
}

/* Smooth hover transitions */
a, button {
  @apply transition-colors duration-200;
}

/* Book card hover effect */
.bg-white {
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}
.bg-white:hover {
  transform: translateY(-2px);
}
</style>