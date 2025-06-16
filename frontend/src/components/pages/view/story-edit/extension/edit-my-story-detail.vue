<template>
  <div class="flex flex-col md:flex-row gap-8">
    <!-- Left Column - Cover Photo -->
    <div class="w-full md:w-64 flex-shrink-0">
      <div class="bg-gray-50 rounded-lg border border-gray-200 overflow-hidden">
        <div class="relative bg-gray-50 aspect-[2/3] w-full">
          <div v-if="!story.cover" class="flex items-center justify-center h-full">
            <button 
              @click="openFileInput"
              class="flex flex-col items-center text-gray-400 hover:text-gray-600"
            >
              <svg class="w-12 h-12 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path>
              </svg>
              <span class="text-sm">Add Cover Image</span>
            </button>
          </div>
          <img v-else :src="story.cover" alt="Cover preview" class="h-full w-full object-cover">
          <input 
            type="file" 
            ref="fileInput"
            class="hidden" 
            accept="image/*"
            @change="handleCoverUpload"
          >
          <button 
            v-if="story.cover"
            @click="removeCover"
            class="absolute top-2 right-2 bg-gray-900 bg-opacity-50 text-white rounded-full p-1 hover:bg-opacity-70"
          >
            <svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M6 18L18 6M6 6l12 12"></path>
            </svg>
          </button>
        </div>
      </div>
      <p class="mt-2 text-xs text-gray-500 text-center">
        Recommended size: 512x800 pixels
      </p>
    </div>

    <!-- Right Column - Story Details -->
    <div class="flex-1 bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
      <div class="p-6 space-y-6">
        <!-- Title -->
        <div>
          <input
            v-model="story.title"
            type="text"
            class="w-full px-0 py-3 text-2xl font-bold border-none focus:outline-none focus:ring-0 placeholder-gray-400"
            placeholder="Title"
            maxlength="100"
          >
          <div class="text-right text-xs text-gray-400 mt-1">
            {{ story.title.length }}/100
          </div>
        </div>

        <!-- Description -->
        <div>
          <textarea
            v-model="story.description"
            rows="5"
            class="w-full px-0 py-2 border-none focus:outline-none focus:ring-0 placeholder-gray-400 resize-none"
            placeholder="Tell readers what your story is about..."
            maxlength="2000"
          ></textarea>
          <div class="text-right text-xs text-gray-400 mt-1">
            {{ story.description.length }}/2000
          </div>
        </div>

        <!-- Target Audience -->
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-2">Target Audience *</label>
          <select
            v-model="story.targetAudience"
            class="w-full px-3 py-2 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-gray-400"
            required
          >
            <option value="" disabled>Select target audience</option>
            <option
              v-for="audience in TargetAudience"
              :value="audience.value"
              :key="audience.value"
              :disabled="story.ageRating === 1 && audience.value === 'teen'"
            >
              {{ audience.label }}
            </option>
          </select>
        </div>

        <!-- Language -->
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-2">Language</label>
          <select
            v-model="story.language"
            class="w-full px-3 py-2 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-gray-400"
          >
            <option value="">Select a language</option>
            <option value="en">English</option>
            <option value="id">Indonesian</option>
          </select>
        </div>

        <!-- Category -->
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-2">Category</label>
          <select
            v-model="selectedCategory"
            @change="addCategory"
            :disabled="story.category.length >= 3"
            class="w-full px-3 py-2 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-gray-400"
          >
            <option value="">Select a category</option>
            <option v-for="cat in category" :value="cat.id" :key="cat.id">{{ cat.name }}</option>
          </select>
          <div class="flex flex-wrap mt-2 gap-1">
            <span 
              v-for="(catId, index) in story.category" 
              :key="index"
              class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800"
            >
              {{ getCategoryName(catId) }}
              <button 
                @click="removeCategory(index)"
                class="ml-1 text-gray-500 hover:text-gray-700"
              >
                ×
              </button>
            </span>
          </div>
        </div>

        <!-- Tags -->
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-2">Tags</label>
          <div class="relative">
            <input
              v-model="tagInput"
              type="text"
              @keydown.enter="addTag"
              @keydown.backspace="handleBackspace"
              :disabled="story.tags.length >= 6"
              class="w-full px-3 py-2 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-gray-400"
              placeholder="Type and press enter"
            >
          </div>
          <div class="flex flex-wrap mt-2 gap-1">
            <span 
              v-for="(tag, index) in story.tags" 
              :key="index"
              class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800"
            >
              {{ tag }}
              <button 
                @click="removeTag(index)"
                class="ml-1 text-gray-500 hover:text-gray-700"
              >
                ×
              </button>
            </span>
          </div>
        </div>

        <!-- Story Settings -->
        <div class="border-t border-gray-100 pt-4">
          <h3 class="text-sm font-medium text-gray-900 mb-3">STORY SETTINGS</h3>
          <div class="space-y-3">
            <div class="flex items-center gap-6">
              <label class="block text-sm text-gray-700 font-medium">Age Rating *</label>
              <div class="flex items-center gap-4">
                <label class="inline-flex items-center">
                  <input
                    type="radio"
                    class="form-radio h-4 w-4 text-gray-900 border-gray-300 focus:ring-gray-500"
                    v-model="story.ageRating"
                    :value="0"
                  >
                  <span class="ml-2 text-sm">General (All Ages)</span>
                </label>
                <label class="inline-flex items-center">
                  <input
                    type="radio"
                    class="form-radio h-4 w-4 text-gray-900 border-gray-300 focus:ring-gray-500"
                    v-model="story.ageRating"
                    :value="1"
                  >
                  <span class="ml-2 text-sm">Mature (18+)</span>
                </label>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, computed, onMounted, watch } from 'vue';
import axios from '../../../../../axios';
import debounce from 'lodash/debounce';

export default {
  props: {
    story: {
      type: Object,
      required: true
    }
  },
  emits: ['update:story'],
  setup(props, { emit }) {
    const fileInput = ref(null);
    const tagInput = ref('');
    const selectedCategory = ref('');
    const suggestedTags = ref([]);
    const category = ref([]);
    const searchResults = ref([]);
    const isSearching = ref(false);

    const TargetAudience = ref([
      { value: 'teen', label: 'Teen (13-18)' },
      { value: 'young_adult', label: 'Young Adult (19-25)' },
      { value: 'adult', label: 'Adult (25+)' }
    ]);

    const getCategoryName = (id) => {
      const catObj = category.value.find(cat => cat.id === id);
      return catObj ? catObj.name : '';
    };

    const openFileInput = () => {
      fileInput.value.click();
    };

    const handleCoverUpload = (event) => {
      const files = event.target.files;
      if (files && files.length > 0) {
        props.story.photos = Array.from(files);
        const reader = new FileReader();
        reader.onload = (e) => {
          props.story.cover = e.target.result;
          emit('update:story', props.story);
        };
        reader.readAsDataURL(files[0]);
      }
    };

    const removeCover = () => {
      props.story.cover = null;
      props.story.photos = [];
      emit('update:story', props.story);
    };

    const addCategory = () => {
      if (
        selectedCategory.value &&
        !props.story.category.includes(selectedCategory.value) &&
        props.story.category.length < 3
      ) {
        props.story.category.push(selectedCategory.value);
        selectedCategory.value = '';
        emit('update:story', props.story);
      }
    };

    const removeCategory = (index) => {
      props.story.category.splice(index, 1);
      emit('update:story', props.story);
    };

    const addTag = () => {
      const tag = String(tagInput.value).trim();
      if (
        tag &&
        !props.story.tags.includes(tag) &&
        props.story.tags.length < 6
      ) {
        props.story.tags.push(tag);
        tagInput.value = '';
        emit('update:story', props.story);
      }
    };

    const selectTag = (tag) => {
      tag = String(tag);
      if (
        !props.story.tags.includes(tag) &&
        props.story.tags.length < 6
      ) {
        props.story.tags.push(tag);
        tagInput.value = '';
        searchResults.value = [];
        emit('update:story', props.story);
      }
    };

    const removeTag = (index) => {
      props.story.tags.splice(index, 1);
      emit('update:story', props.story);
    };

    const handleBackspace = (e) => {
      if (tagInput.value === '' && props.story.tags.length > 0) {
        props.story.tags.pop();
        emit('update:story', props.story);
      }
    };

    const fetchCategory = async () => {
      try {
        const response = await axios.get('/api/books/category');
        category.value = response.data.data || [];
      } catch (error) {
        console.error('Error fetching category:', error);
      }
    };

    const searchTags = debounce(async (query) => {
      if (!query) {
        searchResults.value = [];
        return;
      }

      try {
        isSearching.value = true;
        const response = await axios.get(`/api/books/tags/search?query=${encodeURIComponent(query)}`);
        searchResults.value = response.data.data || [];
      } catch (error) {
        console.error('Error searching tags:', error);
        searchResults.value = [];
      } finally {
        isSearching.value = false;
      }
    }, 300);

    watch(tagInput, (newValue) => {
      if (newValue.trim()) {
        searchTags(newValue.trim());
      } else {
        searchResults.value = [];
      }
    });

    watch(() => props.story.ageRating, (newVal) => {
      if (newVal === 1 && props.story.targetAudience === 'teen') {
        props.story.targetAudience = '';
        emit('update:story', props.story);
      }
    });

    onMounted(() => {
      fetchCategory();
    });

    return {
      fileInput,
      tagInput,
      selectedCategory,
      category,
      searchResults,
      isSearching,
      TargetAudience,
      getCategoryName,
      openFileInput,
      handleCoverUpload,
      removeCover,
      addCategory,
      removeCategory,
      addTag,
      selectTag,
      removeTag,
      handleBackspace
    };
  }
};
</script> 