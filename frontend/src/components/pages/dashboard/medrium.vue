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
            class="bg-white rounded-xl shadow-md hover:shadow-lg transition-all overflow-hidden group block cursor-pointer relative"
            style="text-decoration: none;"
            @click="goToBook(book, $event)"
          >
            <!-- Cover with subtle hover effect -->
            <div class="relative h-64 bg-gray-100 overflow-hidden">
              <img
                :src="book.photos?.[0]?.path 
                    ? `https://medriumstorage.blob.core.windows.net/article-photos/${book.photos[0].path}` 
                    : 'https://placehold.co/300x450'"
                :alt="book.title"
                class="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <!-- Floating rating badge -->
              <div class="absolute top-3 right-3 bg-white bg-opacity-90 rounded-full p-2 shadow-sm flex items-center cursor-pointer group-rating"
                   @click.stop="openRatingPopover(book.id, $event)">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
                  <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                </svg>
                <span class="text-xs font-medium ml-0.5">{{ Math.floor(book.rating || 0) }}</span>
                <!-- Popover for rating -->
                <div v-if="showRatingPopover && popoverBookId === book.id" class="absolute z-50 top-10 right-0 bg-white border rounded-lg shadow-lg p-3 flex flex-col items-center" @click.stop>
                  <div class="flex space-x-1 mb-2">
                    <svg v-for="i in 5" :key="i" xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 cursor-pointer"
                      :class="{'text-yellow-400': i <= (userRatings[book.id] || hoverRating), 'text-gray-300': i > (userRatings[book.id] || hoverRating)}"
                      viewBox="0 0 20 20" fill="currentColor"
                      @mouseenter="hoverRating = i"
                      @mouseleave="hoverRating = 0"
                      @click.stop="submitRating(book.id, i)">
                      <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                    </svg>
                  </div>
                  <button class="text-xs text-gray-500 hover:text-blue-700 mt-1" @click.stop="closeRatingPopover">Tutup</button>
                </div>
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
                  <span>Views: {{ formatReadCount(book.total_read || 0) }}</span>
                </div>
                
                <!-- Rating stars -->
                <div class="flex items-center">
                </div>
              </div>
              
              <!-- Category display (moved here) -->
              <div class="mt-1 flex items-center relative">
                <span v-if="book.category && book.category.length" class="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                  {{ book.category[0].name }}
                </span>
                <button v-if="book.category && book.category.length > 1" class="text-xs text-blue-600 underline focus:outline-none" @click.stop="openCategoryPopover(book.id, $event)">
                  More
                </button>
                <!-- Popover for categories -->
                <div v-if="showCategoryPopover && popoverCategoryBookId === book.id" class="category-popover absolute mt-2 z-50 left-0 bg-white border rounded-lg shadow-2xl p-4 flex flex-col min-w-[180px] min-h-[80px]" @click.stop>
                  <button class="absolute top-2 right-2 text-gray-400 hover:text-red-500 text-lg font-bold" @click.stop="closeCategoryPopover" aria-label="Close">×</button>
                  <span v-for="cat in book.category" :key="cat.id" class="text-xs text-gray-700 px-2 py-0.5 my-0.5 rounded hover:bg-blue-50">{{ cat.name }}</span>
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
                <img :src="author.photo ? `https://medriumstorage.blob.core.windows.net/article-photos/${author.photo}` : 'https://placehold.co/40x40'" :alt="author.username" class="w-full h-full object-cover">
              </div>
              <div class="flex-1">
                <h4 class="font-medium">{{ author.username }}</h4>
                <p class="text-xs text-gray-500">{{ author.total_followers }} followers</p>
              </div>
              <button
                class="text-xs px-3 py-1 rounded-full transition-colors duration-200"
                :class="authorFollowStatus[author.id] 
                  ? 'bg-blue-700 text-white hover:bg-blue-800' 
                  : 'bg-blue-100 text-blue-700 hover:bg-blue-200'"
                @click="handleFollow(author.id)"
              >
                {{ authorFollowStatus[author.id] ? 'Following' : 'Follow' }}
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
              #{{ tag.name }}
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
      userRatings: {},
      showRatingPopover: false,
      popoverBookId: null,
      hoverRating: 0,
      authorFollowStatus: {},
      showCategoryPopover: false,
      popoverCategoryBookId: null,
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
        // Simpan status follow tiap author (asumsi backend mengembalikan is_followed)
        this.authorFollowStatus = {};
        this.authors.forEach(author => {
          this.authorFollowStatus[author.id] = !!author.is_followed;
        });

        this.fetchAllUserRatings();

      } catch (error) {
        this.error = error?.response?.data?.message || error?.message || 'Terjadi kesalahan.';
      } finally {
        this.loading = false;
      }
    },
    async fetchAllUserRatings() {
      if (!this.books.length) return;
      try {
        const bookIds = this.books.map(book => book.id);
        // Gunakan GET dengan params agar sesuai dengan route
        const res = await axios.get('/api/books/ratings', { params: { book_ids: bookIds } });
        this.userRatings = res.data || {};
      } catch (e) {
        this.userRatings = {};
      }
    },
    openRatingPopover(bookId, event) {
      this.popoverBookId = bookId;
      this.showRatingPopover = true;
      this.hoverRating = 0;
      document.addEventListener('click', this.handleClickOutsidePopover);
    },
    closeRatingPopover() {
      this.showRatingPopover = false;
      this.popoverBookId = null;
      this.hoverRating = 0;
      document.removeEventListener('click', this.handleClickOutsidePopover);
    },
    handleClickOutsidePopover(e) {
      if (!e.target.closest('.group-rating')) {
        this.closeRatingPopover();
      }
    },
    async submitRating(bookId, rating) {
      try {
        const response = await axios.post(`/api/books/${bookId}/ratings`, { rating });
        this.$set(this.userRatings, bookId, rating);
        const bookIndex = this.books.findIndex(b => b.id === bookId);
        if (bookIndex !== -1) {
          this.$set(this.books[bookIndex], 'rating', response.data.newAverageRating);
        }
      } catch (e) {
        // Optional: handle error if needed
      } finally {
        // Force full page reload regardless of success or failure
        window.location.reload();
      }
    },
    handleTagClick: debounce(async function(tagId) {
      try {
        await axios.post(`/api/books/tags/${tagId}/click`);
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
    },
    async handleFollow(authorId) {
      try {
        console.log('Mulai handleFollow', authorId, this.authorFollowStatus[authorId]);
        if (this.authorFollowStatus[authorId]) {
          // Unfollow
          const res = await axios.delete(`/api/user/unfollow/${authorId}`);
          this.authorFollowStatus = { ...this.authorFollowStatus, [authorId]: false };
        } else {
          // Follow
          const res = await axios.post(`/api/user/follow/${authorId}`);
          this.authorFollowStatus = { ...this.authorFollowStatus, [authorId]: true };
        }
      } catch (e) {
        console.error('Follow/Unfollow error:', e);
        alert(e?.response?.data?.message || 'Gagal follow/unfollow user');
      }
    },
    openCategoryPopover(bookId, event) {
      this.popoverCategoryBookId = bookId;
      this.showCategoryPopover = true;
      document.addEventListener('click', this.handleClickOutsideCategoryPopover);
    },
    closeCategoryPopover() {
      this.showCategoryPopover = false;
      this.popoverCategoryBookId = null;
      document.removeEventListener('click', this.handleClickOutsideCategoryPopover);
    },
    handleClickOutsideCategoryPopover(e) {
      if (!e.target.closest('.relative')) {
        this.closeCategoryPopover();
      }
    },
    goToBook(book, event) {
      // Cek jika klik terjadi pada elemen interaktif
      if (
        event.target.closest('.group-rating') ||
        event.target.closest('.category-popover') ||
        event.target.closest('.category-more-btn')
      ) {
        return;
      }
      this.$router.push(`/books/${book.id}/${this.slugify(book.title)}`);
    },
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

.category-popover {
  margin-top: -80px;
}

</style>