<template>
    <div class="login">
      <h2>Login</h2>
      <form @submit.prevent="loginUser">
        <div>
          <label for="email">Email</label>
          <input type="email" id="email" v-model="form.email" required />
        </div>
  
        <div>
          <label for="password">Password</label>
          <input type="password" id="password" v-model="form.password" required />
        </div>
  
        <button type="submit">Login</button>
      </form>
  
      <div v-if="error" class="error">{{ error }}</div>
    </div>
  </template>
  
  <script>
  export default {
    data() {
      return {
        form: {
          email: '',
          password: '',
        },
        error: null,
      }
    },
    methods: {
      async loginUser() {
        try {
          // Kirim data login ke backend menggunakan Axios
          const response = await this.$axios.post('/login', this.form);
  
          // Jika login sukses, simpan token di localStorage
          localStorage.setItem('access_token', response.data.access_token);
          
          // Redirect ke halaman setelah login (misalnya Home)
          this.$router.push('/');
        } catch (err) {
          // Menampilkan error jika login gagal
          this.error = err.response?.data?.message || 'Login gagal. Cek email dan password!';
        }
      }
    }
  }
  </script>
  
  <style scoped>
  /* Styling untuk halaman login */
  .login {
    max-width: 400px;
    margin: 0 auto;
    padding: 20px;
    border: 1px solid #ccc;
  }
  
  form div {
    margin-bottom: 15px;
  }
  
  .error {
    color: red;
  }
  </style>
  