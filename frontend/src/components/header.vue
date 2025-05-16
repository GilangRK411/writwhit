<template>
  <body>
      <!-- Medrium -->
      <div>
          <div>
              <h1>Medrium</h1>
          </div>
      </div>

      <!-- Search Bar -->
      <div>
          <div>
              <button>Search</button>
          </div>
      </div>

      <!-- Write Button -->
      <div>
          <div>
              <img src="" alt="">
              <div>
                  <p>

                  </p>
              </div>
          </div>
      </div>

      <!-- Notification -->
      <div>
          <div>
              <img src="" alt="">
          </div>

      </div>

      <!-- Profile -->
      <div>
          <div v-if="photoUrl">
              <img :src="photoUrl" alt="User Photo" />
          </div>
      </div>
  </body>
</template>

<script>
import axios from '../axios.js'
import { useAuthStore } from './store/auth.js'

export default {
  data() {
    return {
      user: null,
      photoUrl: '',
    };
  },
  mounted() {
    this.fetchUser();
    this.fetchPhoto();
  },
  methods: {
    async fetchUser() {
      try {
        const authStore = useAuthStore();
        const token = authStore.accessToken;
        const res = await axios.get('/api/me', {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        this.user = res.data;
      } catch (error) {
        console.error('Failed to fetch user:', error);
      }
    },
    async fetchPhoto() {
      try {
        const authStore = useAuthStore();
        const token = authStore.accessToken;
        const res = await axios.get('/api/photo', {
          responseType: 'blob',
          headers: {
            Authorization: `Bearer ${token}`,
          },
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