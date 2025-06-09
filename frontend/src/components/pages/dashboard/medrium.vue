<template>
  <div class="min-h-screen font-poppins bg-white">
    <!-- Header -->
    <header class="bg-white border-b">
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
    <main class="container mx-auto px-4 py-8 flex flex-col md:flex-row gap-8">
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

        <!-- User Preference Books -->
        <medrium-book-user-preference v-if="userState.user" />

        <!-- Divider -->
        <div class="my-8 border-t border-gray-200"></div>

        <!-- Popular Books -->
        <medrium-book-populer />
      </section>

      <!-- Right Sidebar -->
      <aside class="w-full md:w-80 flex-shrink-0 space-y-8">
        <!-- Recommended Authors -->
        <div class="bg-white border rounded-lg p-4">
          <h3 class="font-semibold text-lg mb-4 text-gray-800">Top Authors</h3>
          <ul class="space-y-4">
            <li v-for="author in authors.slice(0, 5)" :key="author.id" class="flex items-center">
              <a :href="`/profile/${author.id}`">
                <div class="w-10 h-10 rounded-full bg-gray-100 overflow-hidden mr-3">
                  <img :src="author.photo ? `https://medriumstorage.blob.core.windows.net/article-photos/${author.photo}` : 'https://placehold.co/40x40'" :alt="author.username" class="w-full h-full object-cover">
                </div>
              </a>
              <div class="flex-1">
                <a :href="`/profile/${author.id}`" class="hover:text-blue-800">
                  <h4 class="font-medium">{{ author.username }}</h4>
                </a>
                <a :href="`/profile/${author.id}`" class="text-xs text-gray-500">{{ author.total_followers }} followers</a>
              </div>
              <button
                class="text-xs px-3 py-1 rounded-full transition-colors duration-200"
                :class="authorFollowStatus[author.id] 
                  ? 'bg-blue-700 text-white hover:bg-blue-800' 
                  : 'bg-blue-50 text-blue-700 hover:bg-blue-100'"
                @click="handleFollow(author.id)"
              >
                {{ authorFollowStatus[author.id] ? 'Following' : 'Follow' }}
              </button>
            </li>
          </ul>
        </div>

        <!-- Trending Tags -->
        <div class="bg-white p-4">
          <h3 class="font-semibold text-lg mb-4 text-gray-800">Trending Tags</h3>
          <div class="flex flex-wrap gap-2">
            <a 
              v-for="tag in tags.slice(0, 5)"
              :key="tag.id" 
              :href="`/tags/${tag.id}/${slugify(tag.name)}`"
              @click.native="handleTagClick(tag.id)"
              class="text-xs bg-gray-50 hover:bg-blue-50 text-gray-800 hover:text-blue-800 px-3 py-1 rounded-full"
            >
              #{{ tag.name }}
            </a>
          </div>
        </div>

        <!-- Footer Links -->
        <div class="text-xs text-gray-500 space-y-2 text-center">
          <div class="flex flex-wrap gap-4 justify-center">
            <a href="#" class="hover:text-blue-700">About</a>
            <a href="#" class="hover:text-blue-700">Help</a>
            <a href="#" class="hover:text-blue-700">Terms</a>
            <a href="#" class="hover:text-blue-700">Privacy</a>
            <a href="#" class="hover:text-blue-700">Cookies</a>
          </div>
          <p>© 2025 Medrium. All rights reserved.</p>
        </div>
      </aside>
    </main>
  </div>
</template>

<script>
import axios from '../../../axios';
import { debounce } from 'lodash';
import { userState } from '../../store/auth-state';
import MedriumBookUserPreference from './medrium-book-user-preference.vue';
import MedriumBookPopuler from './medrium-book-populer.vue';

export default {
  name: "WattpadStyleLayout",
  components: {
    MedriumBookUserPreference,
    MedriumBookPopuler
  },
  data() {
    return {
      tags: [],
      authors: [],
      loading: true,
      error: null,
      authorFollowStatus: {},
      userState
    }
  },
  methods: {
    async fetchData() {
      this.loading = true;
      this.error = null;
      
      try {
        const [tagsRes, authorsRes] = await Promise.all([
          axios.get('api/books/tags'),
          axios.get('api/top-authors'),
        ]);

        this.tags = tagsRes.data.data;
        this.authors = authorsRes.data;
        this.authorFollowStatus = {};
        this.authors.forEach(author => {
          this.authorFollowStatus[author.id] = !!author.is_followed;
        });

      } catch (error) {
        this.error = error?.response?.data?.message || error?.message || 'Terjadi kesalahan.';
      } finally {
        this.loading = false;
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
    async handleFollow(authorId) {
      try {
        if (this.authorFollowStatus[authorId]) {
          const res = await axios.delete(`/api/user/unfollow/${authorId}`);
          this.authorFollowStatus = { ...this.authorFollowStatus, [authorId]: false };
        } else {
          const res = await axios.post(`/api/user/follow/${authorId}`);
          this.authorFollowStatus = { ...this.authorFollowStatus, [authorId]: true };
        }
      } catch (e) {
        console.error('Follow/Unfollow error:', e);
        alert(e?.response?.data?.message || 'Gagal follow/unfollow user');
      }
    }
  },
  created() {
    this.fetchData();
  }
}
</script>

<style src="./medrium.css" scoped></style>