<template>
  <div class="min-h-screen bg-white">
    <!-- Navigation -->
    <nav class="border-b border-gray-200 bg-white">
      <div class="px-4 py-4">
        <div class="flex items-center justify-between">

          <!-- Left Section -->
          <div class="flex items-center gap-4">
            <button @click="goBack" class="text-gray-600 hover:text-gray-900">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <div>
              <h1 class="text-xl font-bold text-gray-900">Edit Story Details</h1>
              <p class="text-sm text-gray-600">{{ story.title }}</p>
              <p class="text-xs text-gray-500">Last edited: {{ formatDate(story.updated_at) }}</p>
            </div>
          </div>

          <!-- Right Section -->
          <div class="flex items-center space-x-4">
            <button
              @click="cancelEdit"
              class="px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 transition text-sm font-medium"
            >
              Cancel
            </button>
            <button
              @click="saveStory"
              class="px-4 py-2 bg-gray-900 text-white rounded-md hover:bg-gray-800 transition text-sm font-medium"
            >
              Save Changes
            </button>
          </div>
        </div>
      </div>
    </nav>

    <!-- Tab Navigation -->
    <div class="border-b border-gray-200">
      <div class="container mx-auto px-4">
        <div class="flex space-x-8">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            @click="activeTab = tab.id"
            class="py-4 px-1 border-b-2 text-sm font-medium"
            :class="[
              activeTab === tab.id
                ? 'border-gray-900 text-gray-900'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            ]"
          >
            {{ tab.name }}
          </button>
        </div>
      </div>
    </div>

    <!-- Main Content -->
    <main class="container mx-auto px-4 py-8 max-w-4xl">
      <div v-if="loading" class="flex justify-center items-center h-64">
        <div class="flex flex-col items-center">
          <div class="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-gray-800 mb-4"></div>
          <p class="text-gray-600">Loading story data...</p>
        </div>
      </div>
      <component
        v-else-if="story && story.id"
        :is="currentComponent"
        :story="story"
        @update:story="updateStory"
      />
      <div v-else class="text-center py-12">
        <p class="text-gray-600">Story not found</p>
      </div>
    </main>
  </div>
</template>

<script>
import { ref, computed, onMounted, watch } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import axios from '../../../../axios';
import EditMyStoryDetail from './extension/edit-my-story-detail.vue';
import EditMyStoryChar from './extension/edit-my-story-char.vue';
import EditMyStoryContent from './extension/edit-my-story-content.vue';
import EditMyStoryNotes from './extension/edit-my-story-notes.vue';

export default {
  components: {
    EditMyStoryDetail,
    EditMyStoryChar,
    EditMyStoryContent,
    EditMyStoryNotes
  },
  setup() {
    const router = useRouter();
    const route = useRoute();
    const activeTab = ref('detail');
    const loading = ref(true);
    const story = ref({
      id: null,
      title: '',
      description: '',
      cover: null,
      category: [],
      language: '',
      photos: [],
      tags: [],
      characters: [],
      targetAudience: '',
      ageRating: 0,
      arcs: []
    });

    // Handle query parameters
    onMounted(() => {
      if (route.query.tab) {
        activeTab.value = route.query.tab;
      }
      fetchStoryData();
    });

    // Watch for query parameter changes
    watch(() => route.query, (newQuery) => {
      if (newQuery.tab) {
        activeTab.value = newQuery.tab;
      }
    });

    const tabs = [
      { id: 'detail', name: 'Story Detail' },
      { id: 'characters', name: 'Character Detail' },
      { id: 'content', name: 'Table of Content' },
      { id: 'notes', name: 'Story Notes' }
    ];

    const currentComponent = computed(() => {
      switch (activeTab.value) {
        case 'detail':
          return 'EditMyStoryDetail';
        case 'characters':
          return 'EditMyStoryChar';
        case 'content':
          return 'EditMyStoryContent';
        case 'notes':
          return 'EditMyStoryNotes';
        default:
          return 'EditMyStoryDetail';
      }
    });

    const updateStory = (newStory) => {
      story.value = { ...story.value, ...newStory };
    };

    const fetchStoryData = async () => {
      try {
        const bookId = route.params.bookId;
        if (!bookId) {
          throw new Error('Book ID is required');
        }

        const response = await axios.get(`/api/books/${bookId}`);
        if (response.data && response.data.book) {
          const bookData = response.data.book;
          story.value = {
            id: bookData.id || null,
            title: bookData.title || '',
            description: bookData.description || '',
            cover: bookData.photos?.[0]?.path ? `https://medriumstorage.blob.core.windows.net/article-photos/${bookData.photos[0].path}` : null,
            category: bookData.category.map(cat => cat.id) || [],
            language: bookData.language || '',
            photos: bookData.photos || [],
            tags: bookData.tags.map(tag => tag.name) || [],
            characters: bookData.characters.map(char => ({
              ...char,
              photo: char.path ? `https://medriumstorage.blob.core.windows.net/article-photos/${char.path}` : null
            })) || [],
            targetAudience: bookData.target_audience || '',
            ageRating: bookData.age_rating || 0,
            arcs: bookData.arcs || []
          };
        }
      } catch (error) {
        console.error('Error fetching story:', error);
        alert('Failed to load story data');
        router.push('/my-story'); // Redirect to my stories page if error
      } finally {
        loading.value = false;
      }
    };

    const saveStory = async () => {
      if (!story.value.id) {
        alert('Invalid story data');
        return;
      }

      try {
        const formData = new FormData();
        
        // Data utama
        formData.append('title', story.value.title || '');
        formData.append('description', story.value.description || '');
        formData.append('language', story.value.language || '');
        formData.append('target_audience', story.value.targetAudience || '');
        formData.append('age_rating', story.value.ageRating || 0);

        // Category
        if (story.value.category && story.value.category.length > 0) {
          story.value.category.forEach((cat, i) => {
            formData.append(`category[${i}]`, cat);
          });
        }

        // Tags
        if (story.value.tags && story.value.tags.length > 0) {
          story.value.tags.forEach((tag, i) => {
            formData.append(`tags[${i}]`, tag);
          });
        }

        // Cover photo
        if (story.value.photos && story.value.photos.length > 0) {
          story.value.photos.forEach((file, i) => {
            formData.append(`photos[${i}]`, file);
          });
        }

        const response = await axios.put(`/api/books/${story.value.id}/edit`, formData, {
          headers: {
            'Content-Type': 'multipart/form-data'
          }
        });

        if (response.data) {
          router.push(`/book/${story.value.id}`);
        }
      } catch (error) {
        console.error('Error saving story:', error);
        alert(`Failed to save story: ${error.response?.data?.message || error.message}`);
      }
    };

    const goBack = () => {
      router.push('/my-story');
    };

    const cancelEdit = () => {
      router.push('/my-story');
    };

    const formatDate = (dateStr) => {
      const date = new Date(dateStr);
      return date.toLocaleDateString();
    };

    return {
      activeTab,
      tabs,
      currentComponent,
      story,
      loading,
      updateStory,
      saveStory,
      goBack,
      cancelEdit,
      formatDate
    };
  }
};
</script>

<style scoped>
/* Additional minimal styling */
input:focus, textarea:focus, select:focus {
  box-shadow: none;
}
</style>