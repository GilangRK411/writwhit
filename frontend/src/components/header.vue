<template>
  <div>
    <!-- Loading state: tampilkan loading dulu sebelum data user didapat -->
    <div v-if="isLoading" ></div>
    <!-- Setelah loading selesai -->
    <div v-else>
      <!-- Kalau user belum login -->
      <div v-if="!user" class="bg-white p-2">
        <!-- Header Before Login -->
        <div class="flex justify-between items-center">
          <!-- Left: Logo -->
          <div>
            <a href="/medrium">
              <img src="../assets/icon/Medrium.png" alt="Logo" class="w-14 h-14" />
            </a>
          </div>

          <!-- Right: Our Story + Register + Login -->
          <div class="flex items-center gap-6">
            <p class="text-lg cursor-pointer hover:underline">Our Story</p>
            <a href="/register" class="text-blue-600 hover:underline">Register</a>
            <a href="/login">
              <button class="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700">Login</button>
            </a>
          </div>
        </div>
      </div>

      <!-- Kalau user sudah login -->
      <div v-else class="bg-white p-2">
        <!-- Top Bar After Login -->
        <div class="flex justify-between items-center">

          <!-- Left Section: Logo + Search -->
          <div class="flex items-center gap-4">
            <a href="/medrium">
              <img src="../assets/icon/Medrium.png" alt="Logo" class="w-14 h-14" />
            </a>
          </div>

          <!-- Right Section: Write + Notification + Profile -->
          <div class="flex items-center gap-6">
            <!-- Write -->
            <WriteDropdown :userId="user ? user.id.toString() : ''" />

            <!-- Notification -->
            <img src="../assets/icon/Notifications.png" alt="Notification Icon" class="w-6 h-6" />

            <!-- Profile -->
            <ProfileDropdown :photoUrl="photoUrl" :userId="user ? user.id.toString() : ''" />
          </div>

        </div>
      </div>
    </div>
  </div>
</template>

<script>
import axios from '../axios.js';
import ProfileDropdown from './header-extension/profile-dropdown.vue';
import WriteDropdown from './header-extension/write-dropdown.vue';
import { userState } from './store/auth-state.js';

export default {
  components: {
    ProfileDropdown,
    WriteDropdown
  },
  data() {
    return {
      user: null,
      photoUrl: '',
      isLoading: true,  // loading flag
    };
  },
  mounted() {
    this.fetchUser();
  },
  methods: {
    async fetchUser() {
      try {
        const res = await axios.get('/api/me');
        this.user = res.data;
        if (this.user.photo) {
          this.photoUrl = `https://medriumstorage.blob.core.windows.net/article-photos/${this.user.photo}`;
        } else {
          this.photoUrl = '';
        }
        userState.user = res.data; // update global state
      } catch (error) {
        console.error('Failed to fetch user:', error);
        this.photoUrl = '';
        userState.user = null;
      } finally {
        this.isLoading = false;  // selesai loading user
      }
    },
  },
};
</script>
