<template>
  <div class="bg-white min-h-screen">
    <!-- Loading State -->
    <div v-if="loading" class="text-center py-20">
      <div class="inline-flex items-center justify-center">
        <svg class="animate-spin h-6 w-6 text-gray-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
      </div>
    </div>

    <!-- Error State -->
    <div v-else-if="error" class="text-center py-20">
      <div class="max-w-md mx-auto p-6 bg-white rounded-lg border border-gray-100">
        <svg class="h-10 w-10 text-gray-400 mx-auto mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
        <p class="text-gray-600 mb-4">Couldn't load the book: {{ error }}</p>
        <button @click="fetchBook" class="px-5 py-2 bg-gray-900 text-white rounded-md hover:bg-gray-800 transition-colors text-sm">
          Try Again
        </button>
      </div>
    </div>

    <!-- Content -->
    <div v-else class="container mx-auto px-4 max-w-4xl py-12">
      <!-- Book Header -->
      <div class="flex flex-col md:flex-row gap-8 mb-12">
        <!-- Book Cover -->
        <div class="w-full md:w-1/3 flex-shrink-0">
          <div class="aspect-[2/3] bg-gray-50 rounded-lg overflow-hidden shadow-sm border border-gray-100">
            <img v-if="bookDisplay.photo" :src="bookDisplay.photo" alt="Book cover" class="w-full h-full object-cover" />
            <div v-else class="w-full h-full flex items-center justify-center text-gray-300">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
            </div>
          </div>
          <!-- Owner Info -->
          <div v-if="bookDisplay.owner" class="mt-3 flex items-center gap-2">
            <div class="w-8 h-8 rounded-full bg-gray-200 overflow-hidden flex-shrink-0">
              <img v-if="bookDisplay.owner.avatar" :src="bookDisplay.owner.avatar" alt="Owner" class="w-full h-full object-cover" />
              <div v-else class="w-full h-full flex items-center justify-center text-gray-400">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              </div>
            </div>
            <span class="text-sm text-gray-700">by <span class="font-medium">{{ bookDisplay.owner.name }}</span></span>
          </div>

          <!-- Tags -->
          <div v-if="bookDisplay.tags && bookDisplay.tags.length" class="mt-4 flex flex-wrap gap-2">
            <div v-for="tag in bookDisplay.tags" :key="tag.id" class="text-xs bg-gray-100 hover:bg-blue-100 text-gray-800 hover:text-blue-800 px-3 py-1 rounded-full">
             #{{ tag.name }}
            </div>
          </div>
        </div>

        <!-- Book Info -->
        <div class="flex-1">
          <h1 class="text-3xl font-bold text-gray-900 mb-2">{{ bookDisplay.title }}</h1>
          <div class="flex items-center gap-2 mb-4">
            <div class="flex items-center">
              <svg v-for="i in 5" :key="i" class="w-4 h-4" :class="i <= bookDisplay.rating ? 'text-yellow-400' : 'text-gray-300'" fill="currentColor" viewBox="0 0 20 20">
                <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
              </svg>
            </div>
            <span class="text-sm text-gray-500">{{ bookDisplay.rating.toFixed(1) }} ({{ bookDisplay.reviews }} reviews)</span>
          </div>

          <p class="text-gray-600 mb-2 whitespace-pre-line">{{ bookDisplay.description }}</p>
          <div class="text-xs text-gray-400 mb-6">All Rights Reserved</div>

          <!-- Stats -->
          <div class="flex border-t border-b border-gray-100 py-4 mb-6 divide-x divide-gray-200 bg-white rounded">
            <div class="flex-1 text-center px-2">
              <div class="flex items-center justify-center gap-1 mb-1">
                <img src="./book-icon/view.png" alt="Reads" class="w-4 h-4">
                <span class="text-gray-500 text-xs uppercase tracking-wider">Reads</span>
              </div>
              <div class="text-base font-medium text-gray-900">{{ bookDisplay.reads.toLocaleString() }}</div>
            </div>
            <div class="flex-1 text-center px-2">
              <div class="flex items-center justify-center gap-1 mb-1">
                <img src="./book-icon/likes.png" alt="Likes" class="w-4 h-4">
                <span class="text-gray-500 text-xs uppercase tracking-wider">Likes</span>
              </div>
              <div class="text-base font-medium text-gray-900">{{ bookDisplay.likes.toLocaleString() }}</div>
            </div>
            <div class="flex-1 text-center px-2">
              <div class="flex items-center justify-center gap-1 mb-1">
                <img src="./book-icon/comment.png" alt="Comments" class="w-4 h-4">
                <span class="text-gray-500 text-xs uppercase tracking-wider">Comments</span>
              </div>
              <div class="text-base font-medium text-gray-900">{{ bookDisplay.comments.toLocaleString() }}</div>
            </div>
            <div class="flex-1 text-center px-2">
              <div class="flex items-center justify-center gap-1 mb-1">
                <img src="./book-icon/arcs.png" alt="Arcs" class="w-4 h-4">
                <span class="text-gray-500 text-xs uppercase tracking-wider">Arcs</span>
              </div>
              <div class="text-base font-medium text-gray-900">{{ bookDisplay.arcs.length }}</div>
            </div>
            <div class="flex-1 text-center px-2">
              <div class="flex items-center justify-center gap-1 mb-1">
                <img src="./book-icon/reads-time.png" alt="Read Time" class="w-4 h-4">
                <span class="text-gray-500 text-xs uppercase tracking-wider">Reads</span>
              </div>
              <div class="text-base font-medium text-gray-900">{{ readTime }}</div>
            </div>
          </div>

          <!-- Main Character -->
          <div v-if="bookDisplay.mainCharacters.length" class="bg-gray-50 p-4 rounded-lg">
            <h3 class="text-sm font-medium text-gray-500 uppercase tracking-wider mb-2">Main Characters</h3>
            <!-- Navbar Tab -->
            <div class="flex gap-2 mb-4">
              <button
                v-for="(char, idx) in bookDisplay.mainCharacters"
                :key="idx"
                @click="selectedCharacterIndex = idx; showFullDescription = false"
                :class="[
                  'px-3 py-1 text-sm font-medium border',
                  idx === selectedCharacterIndex ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                ]"
              >
                Main Character {{ idx + 1 }}
              </button>
            </div>
            <!-- Character Detail -->
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-full bg-gray-200 overflow-hidden flex-shrink-0">
                <img v-if="bookDisplay.mainCharacters[selectedCharacterIndex].photo" :src="bookDisplay.mainCharacters[selectedCharacterIndex].photo" alt="Character" class="w-full h-full object-cover" />
                <div v-else class="w-full h-full flex items-center justify-center text-gray-400">
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                </div>
              </div>
              <div>
                <div class="font-medium text-gray-900">{{ bookDisplay.mainCharacters[selectedCharacterIndex].name }}</div>
                <div v-if="bookDisplay.mainCharacters[selectedCharacterIndex].description" class="text-gray-500 text-sm">
                  <span v-if="bookDisplay.mainCharacters[selectedCharacterIndex].description.length > 100">
                    <span v-if="!showFullDescription">
                      {{ bookDisplay.mainCharacters[selectedCharacterIndex].description.slice(0, 100) }}<span v-if="bookDisplay.mainCharacters[selectedCharacterIndex].description.length > 100">...</span>
                      <button class="text-xs text-gray-700 underline ml-1" @click="showFullDescription = true">Show more</button>
                    </span>
                    <span v-else>
                      {{ bookDisplay.mainCharacters[selectedCharacterIndex].description }}
                      <button class="text-xs text-gray-700 underline ml-1" @click="showFullDescription = false">Show less</button>
                    </span>
                  </span>
                  <span v-else>
                    {{ bookDisplay.mainCharacters[selectedCharacterIndex].description }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Divider -->
      <hr class="my-8 border-gray-200" />
      <div>
        <Arcs
          :arcs="bookDisplay.arcs"
          :isOwner="isOwner"
          :bookId="bookId"
          @arc-created="arc => bookDisplay.arcs.unshift(arc)"
          @arcs-updated="arcs => bookDisplay.arcs = arcs"
        />
      </div>
      
      <!-- Divider -->
      <hr class="my-8 border-gray-200" />

      <!-- Rating Section -->
      <div class="mb-12">
        <div class="flex justify-between items-center mb-4">
          <div class="flex items-center gap-2">
            <h2 class="text-lg font-bold text-gray-900">Ratings</h2>
            <button class="ml-2 text-xs text-gray-500 hover:text-gray-700 px-2 py-1 border border-gray-200 rounded">See all</button>
          </div>
          <button class="text-xs text-red-500 hover:text-red-700 px-2 py-1 border border-red-200 rounded flex items-center gap-1">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18.364 5.636l-1.414-1.414A9 9 0 105.636 18.364l1.414 1.414A9 9 0 1018.364 5.636z" />
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3" />
            </svg>
            Report this story
          </button>
        </div>
        <div class="bg-gray-50 rounded-lg p-4 border border-gray-100">
          <div class="flex flex-col md:flex-row gap-4 items-center md:items-start">
            <!-- Overall Rating -->
            <div class="md:w-1/4 flex flex-col items-center justify-center">
              
              <div class="text-2xl font-bold text-gray-900 mb-1">{{ bookDisplay.rating.toFixed(1) }}</div>
              <div class="flex items-center mb-1">
                <svg v-for="i in 5" :key="i" class="w-4 h-4" :class="i <= Math.round(bookDisplay.rating) ? 'text-yellow-400' : 'text-gray-300'" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                </svg>
              </div>
              <div class="text-gray-500 text-xs">{{ bookDisplay.reviews }} reviews</div>
            </div>
            <!-- Rating Distribution -->
            <div class="md:w-3/4 w-full">
              <div v-for="(count, index) in bookDisplay.ratingDistribution" :key="index" class="flex items-center mb-1">
                <div class="text-xs text-gray-500 w-8">{{ 5 - index }}★</div>
                <div class="flex-1 mx-2">
                  <div class="h-1.5 bg-gray-200 rounded-full overflow-hidden">
                    <div 
                      class="h-full bg-yellow-400 rounded-full" 
                      :style="{ width: `${(count / Math.max(...bookDisplay.ratingDistribution, 1)) * 100}%` }"
                    ></div>
                  </div>
                </div>
                <div class="text-xs text-gray-500 w-6 text-right">{{ count }}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import { userState } from '../../../store/auth-state.js';
import axios from '../../../../axios';
import Arcs from '../arc/arcs.vue';

const route = useRoute();
const bookId = route.params.id;

const bookDisplay = ref({
  reads: 0,
  likes: 0,
  comments: 0,
  rating: 0,
  reviews: 0,
  ratingDistribution: [0, 0, 0, 0, 0],
  photo: null,
  title: '',
  description: '',
  mainCharacters: [],
  arcs: [],
  owner: null,
  tags: []
});

const isOwner = ref(false); // Set this based on API response or auth state

const selectedCharacterIndex = ref(0);
const showFullDescription = ref(false);

const loading = ref(true);
const error = ref(null);

const fetchBookRatings = async () => {
  try {
    const response = await axios.get(`/api/books/${bookId}/ratings/`);
    const r = response.data;
    bookDisplay.value.rating = r.average ? Number(r.average) : 0;
    bookDisplay.value.reviews = typeof r.count === 'number' ? r.count : 0;
    bookDisplay.value.ratingDistribution = Array.isArray(r.distribution) ? r.distribution : [0,0,0,0,0];
  } catch (err) {
    bookDisplay.value.rating = 0;
    bookDisplay.value.reviews = 0;
    bookDisplay.value.ratingDistribution = [0,0,0,0,0];
  }
};

const fetchBook = async () => {
  try {
    loading.value = true;
    error.value = null;
    const response = await axios.get(`/api/books/${bookId}`);
    const b = response.data.book;
    
    bookDisplay.value = {
      reads: b.total_read || 0,
      likes: b.total_likes || 0,
      comments: b.total_comments || 0,
      rating: 0, // akan diisi setelah fetch rating
      reviews: 0, // akan diisi setelah fetch rating
      ratingDistribution: [0, 0, 0, 0, 0], // akan diisi setelah fetch rating
      photo: b.photos?.[0]?.path ? `https://medriumstorage.blob.core.windows.net/article-photos/${b.photos[0].path}` : null,
      title: b.title,
      description: b.description,
      mainCharacters: Array.isArray(b.characters) ? b.characters.map(c => ({
        name: c.name,
        photo: c.path ? `https://medriumstorage.blob.core.windows.net/article-photos/${c.path}` : null,
        description: c.description || ''
      })) : [],
      arcs: b.arcs || [],
      owner: b.user ? {
        name: b.user.name,
        avatar: b.user.photo ? `https://medriumstorage.blob.core.windows.net/article-photos/${b.user.photo}` : null
      } : null,
      user_id: b.user_id,
      tags: Array.isArray(b.tags) ? b.tags : []
    };

    isOwner.value = b.is_owner || false;
    selectedCharacterIndex.value = 0;
    showFullDescription.value = false;
    // Setelah data buku, fetch rating
    await fetchBookRatings();
    
    if (userState.user && userState.user.id && b.user_id) {
      isOwner.value = userState.user.id === b.user_id;
    } else {
      isOwner.value = false;
    }
  } catch (err) {
    error.value = err.response?.data?.message || err.message;
  } finally {
    loading.value = false;
  }
};

watch(() => userState.user, () => {
  if (userState.user && userState.user.id && bookDisplay.value.user_id) {
    isOwner.value = userState.user.id === bookDisplay.value.user_id;
  } else {
    isOwner.value = false;
  }
});

// Estimasi waktu baca (dummy: 1 arc = 3 min, atau 1 min per 200 kata deskripsi)
const readTime = computed(() => {
  if (bookDisplay.value.arcs.length > 0) {
    return `${bookDisplay.value.arcs.length * 3} Mins`;
  }
  if (bookDisplay.value.description) {
    const words = bookDisplay.value.description.split(/\s+/).length;
    return `${Math.max(1, Math.round(words / 200))} Mins`;
  }
  return '1 Mins';
});

onMounted(() => {
  fetchBook();
});
</script>

<style scoped>
.line-clamp-1 {
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.line-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>