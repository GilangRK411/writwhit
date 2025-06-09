<!-- components/CharacterEditor.vue -->
<template>
    <div class="border border-gray-200 rounded-lg p-4 mb-4 relative">
      <button 
        @click="$emit('remove')"
        class="absolute top-2 right-2 text-gray-500 hover:text-gray-700"
      >
        <svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M6 18L18 6M6 6l12 12"></path>
        </svg>
      </button>
  
      <div class="flex flex-col md:flex-row gap-4">
        <!-- Character Photo (Optional) -->
        <div class="w-full md:w-32 flex-shrink-0" v-if="showPhoto">
          <div class="relative bg-gray-50 rounded-lg border border-gray-200 overflow-hidden aspect-square">
            <div v-if="!character.photo" class="flex items-center justify-center h-full">
              <button 
                @click="openFileInput"
                class="flex flex-col items-center text-gray-400 hover:text-gray-600 text-xs"
              >
                <svg class="w-8 h-8 mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path>
                </svg>
                <span>Add Photo</span>
              </button>
            </div>
            <img v-else :src="character.photo" alt="Character preview" class="h-full w-full object-cover">
            <input 
              type="file" 
              ref="fileInput"
              class="hidden" 
              accept="image/*"
              @change="handlePhotoUpload"
            >
            <button 
              @click="removePhoto"
              class="absolute top-1 right-1 bg-white rounded-full p-1 shadow-sm"
            >
              <svg class="h-4 w-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
              </svg>
            </button>
          </div>
        </div>
  
        <!-- Character Details -->
        <div class="flex-1 space-y-3">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Character Name *</label>
            <input
              v-model="character.name"
              type="text"
              class="w-full px-3 py-2 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-gray-400"
              placeholder="Character name"
              required
              maxlength="100"
            >
          </div>
  
          <div v-if="showDescription">
            <div class="flex justify-between items-center mb-1">
              <label class="block text-sm font-medium text-gray-700">Character Description</label>
              <button 
                @click="toggleDescription(false)"
                class="text-gray-400 hover:text-gray-600"
              >
                <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
                </svg>
              </button>
            </div>
            <textarea
              v-model="character.description"
              rows="2"
              class="w-full px-3 py-2 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-gray-400"
              placeholder="Brief description..."
              maxlength="500"
            ></textarea>
          </div>
  
          <div class="flex gap-2 text-sm">
            <button 
              v-if="!showPhoto"
              @click="togglePhoto(true)"
              class="text-gray-500 hover:text-gray-700 flex items-center"
            >
              <svg class="h-4 w-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"></path>
              </svg>
              Add Photo
            </button>
            <button 
              v-if="!showDescription"
              @click="toggleDescription(true)"
              class="text-gray-500 hover:text-gray-700 flex items-center"
            >
              <svg class="h-4 w-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"></path>
              </svg>
              Add Description
            </button>
          </div>
        </div>
      </div>
    </div>
  </template>
  
  <script>
  import { ref, watch } from 'vue';
  
  export default {
    props: {
      modelValue: {
        type: Object,
        required: true
      }
    },
    emits: ['update:modelValue', 'remove'],
    setup(props, { emit }) {
      const fileInput = ref(null);
      const showPhoto = ref(false);
      const showDescription = ref(false);
      
      const character = ref({
        name: '',
        description: '',
        photo: null,
        photoFile: null
      });
  
      // Load saved data from localStorage
      const loadSavedData = () => {
        const savedData = localStorage.getItem(`character_${props.modelValue.id || 'new'}`);
        if (savedData) {
          const parsedData = JSON.parse(savedData);
          if (parsedData.photo) {
            character.value.photo = parsedData.photo;
            showPhoto.value = true;
          }
          if (parsedData.description) {
            character.value.description = parsedData.description;
            showDescription.value = true;
          }
          character.value.name = parsedData.name || '';
        }
      };
  
      // Initialize with prop value
      if (props.modelValue) {
        character.value = { ...props.modelValue };
        if (character.value.photo) showPhoto.value = true;
        if (character.value.description) showDescription.value = true;
        loadSavedData(); // Load saved data after initialization
      }
  
      // Save data to localStorage whenever it changes
      watch(character, (newVal) => {
        localStorage.setItem(`character_${props.modelValue.id || 'new'}`, JSON.stringify(newVal));
        emit('update:modelValue', character.value);
      }, { deep: true });
  
      const openFileInput = () => {
        fileInput.value.click();
      };
  
      const handlePhotoUpload = (event) => {
        const files = event.target.files;
        if (files && files.length > 0) {
          character.value.photoFile = files[0];
          const reader = new FileReader();
          reader.onload = (e) => {
            character.value.photo = e.target.result;
            emit('update:modelValue', character.value);
          };
          reader.readAsDataURL(files[0]);
        }
      };
  
      const removePhoto = () => {
        character.value.photo = null;
        character.value.photoFile = null;
        showPhoto.value = false;
        emit('update:modelValue', character.value);
      };
  
      const togglePhoto = (show) => {
        showPhoto.value = show;
        if (!show) {
          character.value.photo = null;
          character.value.photoFile = null;
        }
        emit('update:modelValue', character.value);
      };
  
      const toggleDescription = (show) => {
        showDescription.value = show;
        if (!show) {
          character.value.description = '';
        }
        emit('update:modelValue', character.value);
      };
  
      // Watch for changes
      watch(() => character.value.name, (newVal) => {
        emit('update:modelValue', character.value);
      });
  
      watch(() => character.value.description, (newVal) => {
        emit('update:modelValue', character.value);
      });
  
      return {
        fileInput,
        character,
        showPhoto,
        showDescription,
        openFileInput,
        handlePhotoUpload,
        removePhoto,
        togglePhoto,
        toggleDescription
      };
    }
  };
  </script>