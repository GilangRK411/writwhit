<template>


  <!-- BEFORE LOGIN -->
  <body>
    <div>
      <h1>MEDRIUM</h1>
    </div>
    <div>
      <div>
        <p>Our Story</p>
      </div>
    </div>
    <div>
      <div>
        <p href="/register">Sign in</p>
      </div>
    </div>
    <div>
      <div>
        <button href="/login">Join Us</button>
      </div>
    </div>
  </body>

  <!-- AFTER LOGIN -->
  <body>
      <!-- Medrium -->
      <div>
          <div>
              <h1>MEDRIUM</h1>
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
import axios from '../axios.js';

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
        const res = await axios.get('/api/me');
        this.user = res.data;
      } catch (error) {
        console.error('Failed to fetch user:', error);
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
