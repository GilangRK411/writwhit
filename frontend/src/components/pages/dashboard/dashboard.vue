<template>
    <div class="home">
      <h2>Welcome to My App</h2>
      <p>This is the homepage where users can see the main content.</p>
  
      <!-- Contoh daftar item atau informasi aplikasi -->
      <div class="content">
        <h3>Our Features:</h3>
        <ul>
          <li>Feature 1: User-friendly interface</li>
          <li>Feature 2: Secure Authentication</li>
          <li>Feature 3: Real-time Updates</li>
        </ul>
      </div>
  
      <!-- Tombol untuk mencoba fitur atau mengakses halaman lain -->
      <div class="actions">
        <router-link to="/profile">Go to Profile</router-link>
      </div>
    </div>
  </template>
  
  <script setup>
  // Script kosong jika hanya menampilkan konten statis
  </script>
  
  <style scoped>
  .home {
    padding: 20px;
    font-family: Arial, sans-serif;
  }
  
  .content {
    margin-top: 20px;
  }
  
  .actions {
    margin-top: 20px;
  }
  
  ul {
    list-style-type: none;
  }
  
  ul li {
    margin-bottom: 10px;
  }
  </style>
  