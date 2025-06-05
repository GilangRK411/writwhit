<template>
  <div class="min-h-screen flex items-center justify-center bg-gray-50">
    <div class="w-full max-w-md p-8 space-y-8 bg-white rounded-2xl shadow-xl">
      <div class="flex flex-col items-center">
        <div class="relative group mb-4">
          <div v-if="photoPreview" class="flex justify-center">
            <img :src="photoPreview" alt="Profile Preview" class="w-24 h-24 rounded-full object-cover border-4 border-gray-200 shadow-md" />
          </div>
          <div v-else class="flex justify-center">
            <div class="w-24 h-24 rounded-full bg-gray-200 flex items-center justify-center text-gray-400 text-4xl border-4 border-gray-200 shadow-md">
              <span class="material-icons">person</span>
            </div>
          </div>
          <label for="photo" class="absolute bottom-0 right-0 bg-black bg-opacity-80 text-white rounded-full p-2 cursor-pointer shadow-lg transition-transform transform group-hover:scale-110">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536M9 13h3l8-8a2.828 2.828 0 00-4-4l-8 8v3h3z" /></svg>
            <input
              type="file"
              id="photo"
              @change="handlePhotoUpload"
              accept="image/*"
              class="absolute inset-0 opacity-0 cursor-pointer"
            />
          </label>
        </div>
        <h2 class="text-3xl font-extrabold text-gray-900 mb-2">Register</h2>
      </div>
      <form class="mt-4 space-y-6" @submit.prevent="registerUser">
        <div class="rounded-md shadow-sm space-y-4">
          <div>
            <label for="name" class="block text-base font-medium text-gray-700 mb-1">Name</label>
            <input
              type="text"
              id="name"
              v-model="form.name"
              required
              class="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-black focus:border-black"
            />
          </div>
          <div>
            <label for="username" class="block text-base font-medium text-gray-700 mb-1">Username</label>
            <input
              type="text"
              id="username"
              v-model="form.username"
              required
              class="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-black focus:border-black"
            />
          </div>
          <div>
            <label for="email" class="block text-base font-medium text-gray-700 mb-1">Email</label>
            <input
              type="email"
              id="email"
              v-model="form.email"
              required
              class="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-black focus:border-black"
            />
          </div>
          <div>
            <label for="password" class="block text-base font-medium text-gray-700 mb-1">Password</label>
            <input
              type="password"
              id="password"
              v-model="form.password"
              required
              class="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-black focus:border-black"
            />
          </div>
          <div>
            <label for="birthdate" class="block text-base font-medium text-gray-700 mb-1">Birthdate</label>
            <input
              type="date"
              id="birthdate"
              v-model="form.birthdate"
              class="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-black focus:border-black"
            />
          </div>
        </div>
        <div v-if="error" class="text-sm text-red-600 text-center">
          {{ error }}
        </div>
        <div>
          <button
            type="submit"
            :disabled="isSubmitting"
            class="w-full flex justify-center py-2 px-4 border border-transparent rounded-full shadow-sm text-base font-semibold text-white bg-black hover:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-black disabled:opacity-50 transition-all duration-150"
          >
            {{ isSubmitting ? 'Processing...' : 'Register' }}
          </button>
        </div>
        <CategorySelector
          v-if="showCategoryPopup"
          :categories="availableCategories"
          @selected="handleCategorySelection"
          @cancel="showCategoryPopup = false"
        />
      </form>
    </div>
  </div>
</template>

<script>
import CategorySelector from './register-category-selector.vue';

export default {
  components: {
    CategorySelector
  },
  data() {
    return {
      form: {
        name: '',
        username: '',
        email: '',
        password: '',
        birthdate: '',
        photo: null,
        category_preferences: []
      },
      photoPreview: null,
      availableCategories: [],
      showCategoryPopup: false,
      isSubmitting: false,
      error: null
    };
  },
  async mounted() {
    // Fetch available categories when component loads
    try {
      const response = await this.$axios.get('/api/books/category');
      this.availableCategories = response.data.data;
    } catch (error) {
      console.error('Failed to fetch categories', error);
    }
  },
  methods: {
    async registerUser() {
      this.error = null;
      this.isSubmitting = true;
      try {
        if (!this.form.name || !this.form.email || !this.form.password) {
          throw new Error('Please fill all required fields');
        }
        if (this.form.category_preferences.length === 0) {
          this.showCategoryPopup = true;
          this.isSubmitting = false;
          return;
        }
        const formData = new FormData();
        for (const key in this.form) {
          if (key === 'category_preferences') {
            this.form.category_preferences.forEach((cat, idx) => {
              formData.append(`category_preferences[${idx}]`, cat);
            });
          } else if (key === 'photo' && this.form.photo) {
            formData.append('photo', this.form.photo);
          } else if (this.form[key] !== null && this.form[key] !== undefined) {
            formData.append(key, this.form[key]);
          }
        }
        await this.$axios.post('/api/register', formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        this.$router.push('/login');
      } catch (error) {
        this.handleError(error);
      } finally {
        this.isSubmitting = false;
      }
    },
    handleCategorySelection(selectedCategories) {
      this.form.category_preferences = selectedCategories;
      this.showCategoryPopup = false;
      this.submitForm();
    },
    async submitForm() {
      try {
        this.isSubmitting = true;
        const formData = new FormData();
        for (const key in this.form) {
          if (key === 'category_preferences') {
            this.form.category_preferences.forEach((cat, idx) => {
              formData.append(`category_preferences[${idx}]`, cat);
            });
          } else if (key === 'photo' && this.form.photo) {
            formData.append('photo', this.form.photo);
          } else if (this.form[key] !== null && this.form[key] !== undefined) {
            formData.append(key, this.form[key]);
          }
        }
        await this.$axios.post('/api/register', formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        this.$router.push('/login');
      } catch (error) {
        this.handleError(error);
      } finally {
        this.isSubmitting = false;
      }
    },
    handleError(error) {
      if (error.response) {
        if (error.response.data.errors) {
          this.error = Object.values(error.response.data.errors).flat().join(' ');
        } else {
          this.error = error.response.data.message || 'Registration failed';
        }
      } else if (error.request) {
        this.error = 'No response from server. Please check your connection.';
      } else {
        this.error = error.message || 'An error occurred while setting up the request.';
      }
    },
    handlePhotoUpload(event) {
      const file = event.target.files[0];
      if (!file) return;
      if (file.size > 2 * 1024 * 1024) {
        this.error = 'Image size should be less than 2MB';
        return;
      }
      this.form.photo = file;
      this.photoPreview = URL.createObjectURL(file);
    },
  },
};
</script>