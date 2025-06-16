<template>
    <div class="relative border border-gray-200 rounded-lg p-4">
      <!-- Image Upload/Display -->
      <div v-if="!modelValue.url" class="flex flex-col items-center justify-center py-8">
        <input 
          type="file" 
          @change="handleImageUpload"
          accept="image/*"
          class="hidden"
          ref="fileInput"
        />
        <button
          @click="$refs.fileInput.click()"
          class="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50 transition flex items-center"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 mr-2" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M4 3a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V5a2 2 0 00-2-2H4zm12 12H4l4-8 3 6 2-4 3 6z" clip-rule="evenodd" />
          </svg>
          Upload Image
        </button>
      </div>
      
      <div v-else>
        <img :src="modelValue.url" class="w-full h-auto rounded-lg mb-4" />
        <input
          v-model="modelValue.caption"
          placeholder="Add a caption..."
          class="w-full text-sm text-gray-600 outline-none placeholder-gray-400 border-t border-gray-100 pt-2"
        />
      </div>
      
      <!-- Delete Button -->
      <button
        @click="$emit('delete')"
        class="absolute -right-2 -top-2 bg-gray-800 text-white rounded-full p-1 hover:bg-gray-700 transition"
        title="Delete block"
      >
        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
          <path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd" />
        </svg>
      </button>
    </div>
  </template>
  
  <script>
  import { ref } from 'vue';
  
  export default {
    props: {
      modelValue: {
        type: Object,
        required: true,
      },
    },
    emits: ['update:modelValue', 'delete'],
    setup(props, { emit }) {
      const handleImageUpload = (event) => {
        const file = event.target.files[0];
        if (!file) return;
  
        // In a real app, you would upload to a server
        // Here we'll just create a local URL for preview
        const url = URL.createObjectURL(file);
        emit('update:modelValue', {
          ...props.modelValue,
          url,
        });
      };
  
      return {
        handleImageUpload,
      };
    },
  };
  </script>