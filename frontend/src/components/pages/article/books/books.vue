<template>
  <div class="min-h-screen bg-white">
    <!-- Main Content -->
    <main class="container mx-auto px-4 py-8 max-w-6xl">
      <div class="flex justify-between items-center mb-8">
        <h1 class="text-2xl font-bold text-gray-900">Create New Story</h1>
        <button
          @click="saveStory"
          class="px-4 py-2 bg-gray-900 text-white rounded-md hover:bg-gray-800 transition text-sm font-medium"
        >
          Publish
        </button>
      </div>
      
      <!-- Wattpad-style Layout -->
      <div class="flex flex-col md:flex-row gap-8">
        <!-- Left Column - Cover Photo (fixed width like Wattpad) -->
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
                @click="story.cover = null"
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

        <!-- Right Column - Story Details (flexible width) -->
        <div class="flex-1 bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
          <div class="p-6">
            <div class="mb-6">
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

            <div class="mb-6">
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

          <!-- Add Character Editor -->
          <div class="mb-6">
            <div class="flex justify-between items-center mb-3">
              <h3 class="text-sm font-medium text-gray-900">MAIN CHARACTERS</h3>
              <button
                @click="addCharacter"
                class="text-sm text-gray-600 hover:text-gray-900 flex items-center"
              >
                <svg class="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"></path>
                </svg>
                Add Character
              </button>
            </div>

            <div v-if="story.characters.length === 0" class="text-center py-4 text-sm text-gray-500">
              No characters added yet
            </div>

            <CharacterEditor
              v-for="(character, index) in story.characters"
              :key="index"
              v-model="story.characters[index]"
              @remove="removeCharacter(index)"
              class="mb-3"
            />
          </div>

          <!-- Target Audience -->
          <div class="mb-6">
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

            <div class="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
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
                    v-for="(catId, index) in story.category.slice(0, 3)" 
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
                  <span 
                    v-if="story.category.length > 3"
                    class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800"
                  >
                    +{{ story.category.length - 3 }} more
                  </span>
                </div>
              </div>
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
                  <!-- Search Results Dropdown -->
                  <div v-if="tagInput && (searchResults.length > 0 || isSearching)" 
                       class="absolute z-10 mt-1 w-full bg-white shadow-lg rounded-md border border-gray-200 max-h-60 overflow-auto">
                    <div v-if="isSearching" class="px-4 py-2 text-sm text-gray-500">
                      Searching...
                    </div>
                    <div v-else>
                      <div 
                        v-for="tag in searchResults" 
                        :key="tag.id"
                        @click="selectTag(tag.name)"
                        class="px-4 py-2 text-sm hover:bg-gray-50 cursor-pointer flex justify-between items-center"
                      >
                        <span>{{ tag.name }}</span>
                      </div>
                    </div>
                  </div>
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
            </div>

            <div class="mb-6">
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
    </main>
  </div>
</template>

<script>
import { ref, computed, onMounted, watch } from 'vue';
import { useRouter } from 'vue-router';
import axios from '../../../../axios';
import CharacterEditor from './character-editor.vue';
import debounce from 'lodash/debounce';

export default {
  components: {
    CharacterEditor
  },
  setup() {
    const router = useRouter();
    const fileInput = ref(null);
    const tagInput = ref('');
    const selectedCategory = ref('');
    const suggestedTags = ref([]);
    const category = ref([]);
    const searchResults = ref([]);
    const isSearching = ref(false);
    
    const story = ref({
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
    });

    // Load saved data from localStorage
    const loadSavedData = () => {
      const savedData = localStorage.getItem('storyFormData');
      if (savedData) {
        const parsedData = JSON.parse(savedData);
        // Handle cover image separately since it's a base64 string
        if (parsedData.cover) {
          story.value.cover = parsedData.cover;
        }
        // Handle other data
        story.value = {
          ...story.value,
          ...parsedData,
          cover: story.value.cover // Preserve the cover image
        };
      }
    };

    // Save data to localStorage whenever it changes
    watch(story, (newVal) => {
      localStorage.setItem('storyFormData', JSON.stringify(newVal));
    }, { deep: true });

    // Clear saved data after successful submission
    const clearSavedData = () => {
      localStorage.removeItem('storyFormData');
    };

    const addCharacter = () => {
      story.value.characters.push({
        name: '',
        description: '',
        photo: null,
        photoFile: null
      });
    };

    const TargetAudience = ref([
      { value: 'teen', label: 'Teen (13-18)' },
      { value: 'young_adult', label: 'Young Adult (19-25)' },
      { value: 'adult', label: 'Adult (25+)' }
    ]);

    const removeCharacter = (index) => {
      story.value.characters.splice(index, 1);
    };

    const availableCategory = computed(() => {
      return category.value.filter(cat => !story.value.category.includes(cat.id));
    });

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
        story.value.photos = Array.from(files);
        // Preview hanya gambar pertama
        const reader = new FileReader();
        reader.onload = (e) => {
          story.value.cover = e.target.result;
        };
        reader.readAsDataURL(files[0]);
      }
    };

    const filteredTags = computed(() => {
      if (!tagInput.value) return [];
      const input = tagInput.value.toLowerCase();
      // Ensure all tags are strings before using toLowerCase
      return suggestedTags.value
        .map(tag => String(tag))
        .filter(tag => 
          tag.toLowerCase().includes(input) && 
          !story.value.tags.includes(tag)
        );
    });

    const addCategory = () => {
      if (
        selectedCategory.value &&
        !story.value.category.includes(selectedCategory.value) &&
        story.value.category.length < 3 // limit to 3
      ) {
        story.value.category.push(selectedCategory.value);
        selectedCategory.value = '';
      }
    };

    const removeCategory = (index) => {
      story.value.category.splice(index, 1);
    };

    const addTag = () => {
      const tag = String(tagInput.value).trim(); // Ensure tag is string
      if (
        tag &&
        !story.value.tags.includes(tag) &&
        story.value.tags.length < 6 // limit to 6
      ) {
        story.value.tags.push(tag);
        tagInput.value = '';
      }
    };

    const selectTag = (tag) => {
      tag = String(tag); // Ensure tag is string
      if (
        !story.value.tags.includes(tag) &&
        story.value.tags.length < 6 // limit to 6
      ) {
        story.value.tags.push(tag);
        tagInput.value = '';
        searchResults.value = []; // Clear search results after selection
      }
    };

    const removeTag = (index) => {
      story.value.tags.splice(index, 1);
    };

    const handleBackspace = (e) => {
      if (tagInput.value === '' && story.value.tags.length > 0) {
        story.value.tags.pop();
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

    const fetchSuggestedTags = async () => {
      try {
        const response = await axios.get('/api/books/tags');
        // Ensure all tags are strings
        suggestedTags.value = (response.data.data || []).map(tag => String(tag));
      } catch (error) {
        console.error('Error fetching tags:', error);
      }
    };

    // Add debounced search function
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

    // Watch for tag input changes
    watch(tagInput, (newValue) => {
      if (newValue.trim()) {
        searchTags(newValue.trim());
      } else {
        searchResults.value = [];
      }
    });

    const saveStory = async () => {
      // Validation
      if (!story.value.title.trim()) {
        alert('Please enter a title for your story');
        return;
      }

      if (!story.value.category.length) {
        alert('Please select at least one category');
        return;
      }

      if (!story.value.targetAudience) {
        alert('Please select a target audience');
        return;
      }

      if (story.value.characters.length === 0) {
        alert('Please add at least one main character');
        return;
      }

      const hasEmptyNames = story.value.characters.some(c => !c.name.trim());
      if (hasEmptyNames) {
        alert('Please provide names for all characters');
        return;
      }

      try {
        const formData = new FormData();
        
        // Data utama
        formData.append('title', story.value.title);
        formData.append('description', story.value.description);
        formData.append('language', story.value.language);
        formData.append('target_audience', story.value.targetAudience);
        formData.append('age_rating', story.value.ageRating);

        // Category
        story.value.category.forEach((cat, i) => {
          formData.append(`category[${i}]`, cat);
        });

        // Tags
        story.value.tags.forEach((tag, i) => {
          formData.append(`tags[${i}]`, tag);
        });

        // Cover photo
        if (story.value.photos && story.value.photos.length > 0) {
          story.value.photos.forEach((file, i) => {
            formData.append(`photos[${i}]`, file);
          });
        }

        const charactersData = story.value.characters.map(char => ({
          name: char.name,
          description: char.description,
          role: char.role
        }));
        formData.append('characters', JSON.stringify(charactersData));

        story.value.characters.forEach((char, index) => {
          if (char.photoFile) {
            formData.append(`character_photos[${index}]`, char.photoFile);
          }
        });

        const response = await axios.post('/api/books', formData, {
          headers: {
            'Content-Type': 'multipart/form-data'
          }
        });

        clearSavedData(); // Clear saved data after successful submission
        resetForm();

        if (response.data && response.data.id) {
          router.push(`/book/${response.data.id}`); 
        } else {
          router.push('/medrium');
        }
      } catch (error) {
        console.error('Error saving story:', error);
        alert(`Failed to publish story: ${error.response?.data?.message || error.message}`);
      }
    };

    // Fungsi untuk reset form
    const resetForm = () => {
      story.value = {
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
      };
      selectedCategory.value = '';
      tagInput.value = '';
      clearSavedData(); // Clear saved data when form is reset
    };

    // Watch for ageRating changes to clear targetAudience if needed
    watch(
      () => story.value.ageRating,
      (newVal) => {
        if (newVal === 1 && story.value.targetAudience === 'teen') {
          story.value.targetAudience = '';
        }
      }
    );

    onMounted(() => {
      fetchCategory();
      fetchSuggestedTags();
      loadSavedData(); // Load saved data when component mounts
    });

    return {
      fileInput,
      tagInput,
      selectedCategory,
      story,
      category,
      availableCategory,
      suggestedTags,
      filteredTags,
      searchResults,
      isSearching,
      getCategoryName,
      openFileInput,
      handleCoverUpload,
      addCategory,
      removeCategory,
      addTag,
      selectTag,
      removeTag,
      handleBackspace,
      saveStory,
      TargetAudience,
      story,
      addCharacter,
      removeCharacter
    };
  }
};
</script>

<style>
/* Additional minimal styling */
input:focus, textarea:focus, select:focus {
  box-shadow: none;
}
</style>