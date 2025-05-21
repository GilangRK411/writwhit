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
            <button class="px-6 py-2 border rounded-md hover:bg-gray-100">Search</button>
          </div>

          <!-- Right Section: Write + Notification + Profile -->
          <div class="flex items-center gap-6">
            <!-- Write -->
            <a href="/write" class="flex items-center gap-2 text-gray-700">
              <img src="../assets/icon/write.png" alt="Write Icon" class="w-6 h-6" />
            </a>

            <!-- Notification -->
            <img src="../assets/icon/Notifications.png" alt="Notification Icon" class="w-6 h-6" />

            <!-- Profile -->
            <div v-if="photoUrl" class="w-10 h-10">
              <img :src="photoUrl" alt="User Photo" class="w-full h-full rounded-full object-cover" />
            </div>
          </div>

        </div>
      </div>
    </div>
  </div>
</template>

<script>
import axios from '../axios.js';

export default {
  data() {
    return {
      user: null,
      photoUrl: '',
      isLoading: true,  // loading flag
    };
  },
  mounted() {
    this.fetchUser();
    this.fetchPhoto();
  },
  methods: {
    async fetchUser() {
      try {
        const res = await axios.get('/api/me');
        this.user = res.data;
      } catch (error) {
        console.error('Failed to fetch user:', error);
      } finally {
        this.isLoading = false;  // selesai loading user
      }
    },
    async fetchPhoto() {
      try {
        const res = await axios.get('/api/photo', {
          responseType: 'blob',
        });
        const blob = res.data;
        this.photoUrl = URL.createObjectURL(blob);
      } catch (error) {
        console.error('Failed to fetch photo:', error);
      }
    },
  },
};
</script>
