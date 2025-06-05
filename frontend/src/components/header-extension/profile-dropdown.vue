<template>
    <div class="relative">
      <!-- Profile Image Trigger -->
      <div @click="toggleDropdown" class="cursor-pointer">
        <img :src="photoUrl" alt="User Photo" class="w-10 h-10 rounded-full object-cover" />
      </div>
  
      <!-- Dropdown Menu -->
      <div v-if="isOpen" class="absolute right-0 mt-2 w-48 bg-white rounded-md shadow-lg py-1 z-50">
        <!-- My Profile -->
        <a :href="`/profile/${userId}`" class="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">My Profile</a>
        
        <!-- Divider -->
        <div class="border-t border-gray-200 my-1"></div>
        
        <!-- Notification -->
        <a href="/notifications" class="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">Notification</a>
        
        <!-- My Library -->
        <a href="/library" class="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">My Library</a>
        
        <!-- Setting -->
        <a href="/settings" class="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">Setting</a>
        
        <!-- Divider -->
        <div class="border-t border-gray-200 my-1"></div>
        
        <!-- Help -->
        <a href="/help" class="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">Help</a>
        
        <!-- Logout -->
        <a href="#" @click.prevent="logout" class="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">Logout</a>
      </div>
    </div>
  </template>
  
  <script>
  import axios from '../../axios';
  import Cookies from 'js-cookie';

  export default {
    props: {
      photoUrl: {
        type: String,
        required: true
      },
      userId: {
        type: [String, Number],
        required: true
      }
    },
    data() {
      return {
        isOpen: false
      };
    },
    methods: {
      toggleDropdown() {
        this.isOpen = !this.isOpen;
      },
      async logout() {
        try {
          const res = await axios.post('/api/logout');
          if (res.status === 200) {
            this.$router.push('/');
            Cookies.remove('access_token');
            Cookies.remove('refresh_token');
            window.location.reload();
          }
        } catch (error) {
          console.error('Failed to logout:', error);
        }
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