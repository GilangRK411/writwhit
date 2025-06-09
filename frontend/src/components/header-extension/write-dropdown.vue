<template>
    <div class="relative">
      <!-- Write Icon Trigger -->
      <div @click="toggleDropdown" class="cursor-pointer">
        <img src="../../assets/icon/write.png" alt="Write Icon" class="w-6 h-6" />
      </div>
  
      <!-- Dropdown Menu -->
      <div v-if="isOpen" class="absolute right-0 mt-2 w-48 bg-white rounded-md shadow-lg py-1 z-50">
        <!-- Create New Story -->
        <a href="/create-books" class="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">Create New Story</a>
        
        <!-- My Stories -->
        <a :href="`/my-story/${userId}`" class="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">My Stories</a>
      </div>
    </div>
  </template>
  
  <script>
  import axios from '../../axios';

  export default {
    data() {
      return {
        isOpen: false
      };
    },
    props: {
      userId: {
        type: [String, Number],
        required: true
      },
    },
    methods: {
      toggleDropdown() {
        this.isOpen = !this.isOpen;
      },
      closeDropdownOnClickOutside(event) {
        if (!this.$el.contains(event.target)) {
          this.isOpen = false;
        }
      }
    },
    mounted() {
      document.addEventListener('click', this.closeDropdownOnClickOutside);
    },
    beforeDestroy() {
      document.removeEventListener('click', this.closeDropdownOnClickOutside);
    }
  };
  </script>