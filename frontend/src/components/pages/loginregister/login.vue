<template>
  <div class="login">
    <h2>Login</h2>
    <form @submit.prevent="loginUser">
      <div class="input-group">
        <label for="email">Email</label>
        <input type="email" id="email" v-model="form.email" required placeholder="Enter your email" />
      </div>

      <div class="input-group">
        <label for="password">Password</label>
        <input type="password" id="password" v-model="form.password" required placeholder="Enter your password" />
      </div>

      <button type="submit" :disabled="isLoading">Login</button>

      <div v-if="isLoading" class="loading">Loading...</div>

      <div v-if="error" class="error">{{ error }}</div>
    </form>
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
      isLoading: false, // untuk handle loading state
    };
  },
  methods: {
    async loginUser() {
      this.isLoading = true;
      this.error = null; // Reset error message sebelum login

      try {
        // Kirim data login ke backend menggunakan Axios
        const response = await this.$axios.post('/api/login', this.form, { withCredentials: true });

        // Jika login sukses, simpan access token di localStorage
        localStorage.setItem('access_token', response.data.access_token);

        // Redirect ke halaman setelah login (misalnya Home)
        this.$router.push('/dashboard');
      } catch (err) {
        // Menampilkan error jika login gagal
        this.error = err.response?.data?.message || 'Login gagal. Cek email dan password!';
      } finally {
        this.isLoading = false; // Set loading ke false setelah selesai
      }
    }
  }
};
</script>

<style scoped>
/* Styling untuk halaman login */
.login {
  max-width: 360px;
  margin: 0 auto;
  padding: 30px;
  border-radius: 8px;
  background-color: #ffffff;
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
}

h2 {
  text-align: center;
  color: #333;
  font-size: 24px;
  margin-bottom: 20px;
}

.input-group {
  margin-bottom: 20px;
}

label {
  font-size: 14px;
  color: #666;
  margin-bottom: 5px;
  display: block;
}

input {
  width: 100%;
  padding: 12px;
  border-radius: 4px;
  border: 1px solid #ddd;
  font-size: 16px;
  box-sizing: border-box;
}

input:focus {
  outline: none;
  border-color: #4caf50;
}

button {
  width: 100%;
  padding: 12px;
  background-color: #4caf50;
  color: white;
  border: none;
  border-radius: 4px;
  font-size: 16px;
  cursor: pointer;
  transition: background-color 0.3s ease;
}

button:disabled {
  background-color: #ccc;
}

button:hover:not(:disabled) {
  background-color: #45a049;
}

.loading {
  text-align: center;
  font-size: 14px;
  color: #888;
  margin-top: 10px;
}

.error {
  color: red;
  font-size: 14px;
  margin-top: 15px;
  text-align: center;
}
</style>
