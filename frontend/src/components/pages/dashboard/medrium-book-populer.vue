<template>
  <div class="mb-8">
    <h2 class="text-xl font-bold mb-4">Most Popular Books</h2>
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-6">
      <div
        v-for="book in popularBooks"
        :key="book.id"
        class="bg-white border rounded-lg hover:border-blue-200 transition-all overflow-hidden group block cursor-pointer relative"
        @click="goToBook(book, $event)"
      >
        <div class="relative aspect-[2/3] bg-gray-50 overflow-hidden">
          <img
            :src="book.photos?.[0]?.path 
                ? `https://medriumstorage.blob.core.windows.net/article-photos/${book.photos[0].path}` 
                : 'https://placehold.co/300x450'"
            :alt="book.title"
            class="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <div class="rating-books absolute top-3 right-0 bg-white border rounded-l-full p-2 flex items-center">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
              <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
            </svg>
            <span class="text-xs font-medium ml-0.5">{{ Math.floor(book.rating || 0) }}</span>
          </div>
        </div>

        <div class="p-4 space-y-3">
          <h3 class="text-lg font-bold text-gray-900 line-clamp-2 leading-tight">{{ book.title }}</h3>
          
          <div class="flex items-center gap-2">
            <span v-if="book.category && book.category.length" class="text-xs py-1 px-2 rounded-full bg-blue-100 text-blue-700 hover:bg-blue-200 transition-colors duration-200 whitespace-nowrap">
              {{ book.category[0].name }}
            </span>
            <button 
              v-if="book.category && book.category.length > 1"
              @click.stop="showCategories(book)"
              class="text-xs text-gray-600 hover:text-gray-800 font-medium flex items-center"
            >
              <span>More</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Categories Popup -->
    <div v-if="selectedBook" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" @click="closeCategories">
      <div class="bg-white rounded-lg p-6 max-w-md w-full mx-4" @click.stop>
        <div class="flex justify-between items-center mb-4">
          <h3 class="text-lg font-semibold text-gray-900">Categories</h3>
          <button @click="closeCategories" class="text-gray-500 hover:text-gray-700 p-1 hover:bg-gray-100 rounded-full transition-colors duration-200">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div class="flex flex-wrap gap-2">
          <a
            v-for="category in selectedBook.category" 
            :key="category.id"
            :href="`/category/${category.id}/${slugify(category.name)}`"
            class="text-sm bg-blue-100 text-blue-700 px-3 py-1.5 rounded-full hover:bg-blue-200 transition-colors duration-200 flex items-center gap-1.5"
          >
            <span>{{ category.name }}</span>
          </a>
        </div>
      </div>
    </div>

    <!-- Divider -->
    <div class="my-8 border-t border-gray-200"></div>
  </div>
</template>

<script>
import axios from '../../../axios';

export default {
  name: 'MedriumBookPopuler',
  data() {
    return {
      popularBooks: [],
      categories: [],
      loading: true,
      error: null,
      selectedBook: null
    }
  },
  methods: {
    async fetchData() {
      this.loading = true;
      this.error = null;
      
      try {
        const [booksRes, categoriesRes] = await Promise.all([
          axios.get('api/books'),
        ]);

        let booksData = booksRes.data.books;
        if (Array.isArray(booksData)) {
          this.popularBooks = booksData;
        } else if (booksData && Array.isArray(booksData.data)) {
          this.popularBooks = booksData.data;
        } else if (booksData && typeof booksData === 'object') {
          this.popularBooks = Object.values(booksData);
        } else {
          this.popularBooks = [];
        }

        // Shuffle the books array
        this.popularBooks = this.shuffleArray(this.popularBooks);
        
        this.categories = categoriesRes.data.data;
      } catch (error) {
        this.error = error?.response?.data?.message || error?.message || 'Terjadi kesalahan.';
      } finally {
        this.loading = false;
      }
    },
    shuffleArray(array) {
      for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
      }
      return array;
    },
    formatReadCount(count) {
      if (count >= 1000000) {
        return (count / 1000000).toFixed(1) + 'M';
      }
      if (count >= 1000) {
        return (count / 1000).toFixed(1) + 'K';
      }
      return count;
    },
    slugify(text) {
      if (!text) return '';
      return text.toString().toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/[^\w\-]+/g, '')
        .replace(/\-\-+/g, '-')
        .replace(/^-+/, '')
        .replace(/-+$/, '');
    },
    goToBook(book, event) {
      window.location.href = `/books/${book.id}/${this.slugify(book.title)}`;
    },
    showCategories(book) {
      this.selectedBook = book;
    },
    closeCategories() {
      this.selectedBook = null;
    }
  },
  created() {
    this.fetchData();
  }
}
</script> 
