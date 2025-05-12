<template>
  <div class="register">
    <h2>Register</h2>
    <form @submit.prevent="registerUser">
      <div>
        <label for="name">Name</label>
        <input type="text" id="name" v-model="form.name" required />
      </div>

      <div>
        <label for="username">Username</label>
        <input type="text" id="username" v-model="form.username" required />
      </div>

      <div>
        <label for="email">Email</label>
        <input type="email" id="email" v-model="form.email" required />
      </div>

      <div>
        <label for="password">Password</label>
        <input type="password" id="password" v-model="form.password" required />
      </div>

      <div>
        <label for="birthdate">Birthdate</label>
        <input type="date" id="birthdate" v-model="form.birthdate" />
      </div>

      <div>
        <label for="photo">Photo</label>
        <input type="file" id="photo" @change="handlePhotoUpload" accept="image/*" />
      </div>

      <button type="submit">Register</button>
    </form>

    <div v-if="error" class="error">{{ error }}</div>
  </div>
</template>

<script>
export default {
  data() {
    return {
      form: {
        name: '',
        username: '',
        email: '',
        password: '',
        birthdate: '',
        photo: null, // this will hold base64
      },
      error: null,
    };
  },
  methods: {
    async registerUser() {
      try {
        const response = await this.$axios.post('/register', this.form);
        alert('User registered successfully');
        this.$router.push('/api/login');
      } catch (error) {
        if (error.response) {
          this.error = error.response.data.message || 'Registration failed';
        } else if (error.request) {
          this.error = 'No response from server. Please check your connection.';
        } else {
          this.error = 'An error occurred while setting up the request.';
        }
      }
    },
    handlePhotoUpload(event) {
      const file = event.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = () => {
        this.form.photo = reader.result; // base64 string
      };
      reader.readAsDataURL(file);
    },
  },
};
</script>

<style scoped>
.register {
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
