<template>
  <div class="mb-8">
    <h2 class="text-xl font-bold mb-6">Because you like {{ userPreferenceCategory }}</h2>
    <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-8 gap-4">
      <div
        v-for="book in preferenceBooks"
        :key="book.id"
        class="bg-white border rounded-lg hover:border-blue-200 transition-all overflow-hidden cursor-pointer"
        @click="goToBook(book)"
      >
        <div class="relative aspect-[2/3] bg-gray-50">
          <img
            :src="book.photos?.[0]?.path 
                ? `https://medriumstorage.blob.core.windows.net/article-photos/${book.photos[0].path}` 
                : 'https://placehold.co/300x450'"
            :alt="book.title"
            class="w-full h-full object-cover"
          />
        </div>
        <div class="p-3">
          <h3 class="text-sm font-medium text-gray-900 line-clamp-2">{{ book.title }}</h3>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import axios from '../../../axios';
import { userState } from '../../store/auth-state';

export default {
  name: 'MedriumBookUserPreference',
  data() {
    return {
      preferenceBooks: [],
      userPreferenceCategory: '',
      userState
    }
  },
  methods: {
    async fetchPreferenceBooks() {
      try {

        const categoryPreferences = this.userState.user?.category_preferences;
        if (categoryPreferences && categoryPreferences.length > 0) {
          this.userPreferenceCategory = categoryPreferences[0].name;

          const categoryId = categoryPreferences[0].id;
          const response = await axios.get(`/api/books/category/${categoryId}`);
          if (response.data.success) {
            this.preferenceBooks = response.data.data.book || [];
          }
        }
      } catch (error) {
        console.error('Error fetching preference books:', error);
      }
    },
    goToBook(book) {
      window.location.href = `/books/${book.id}/${this.slugify(book.title)}`;
    },
    slugify(text) {
      if (!text) return '';
      return text.toString().toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/[^\w\-]+/g, '')
        .replace(/\-\-+/g, '-')
        .replace(/^-+/, '')
        .replace(/-+$/, '');
    }
  },
  created() {
    if (userState.user) {
      this.fetchPreferenceBooks();
    }
  },
  watch: {
    'userState.user': {
      handler(newUser) {
        if (newUser) {
          this.fetchPreferenceBooks();
        }
      },
      immediate: true
    }
  }
}
</script> 