<template>
  <div class="min-h-screen font-poppins bg-gray-100">
    <!-- Header Section -->

    <!-- Main Content Section -->
    <main class="flex flex-col flex-1 px-12 py-8">
      <div class="flex justify-between gap-8">
        <section class="w-2/3 space-y-8">
          <article
            v-for="(article, index) in articles"
            :key="index"
            class="bg-white p-4 rounded-lg shadow-sm"
          >
            <img :src="article.image" alt="Article Image" class="w-full rounded-lg" />
            <h2 class="mt-4 mb-2 text-2xl font-semibold text-gray-800">{{ article.title }}</h2>
            <p class="text-gray-600">{{ article.description }}</p>
          </article>
        </section>

        <aside class="w-1/3 space-y-8">
          <div class="bg-white p-4 rounded-lg shadow-sm">
            <h3 class="text-xl font-semibold mb-4">Tags You Might Like</h3>
            <ul class="space-y-2">
              <li v-for="(tag, index) in tags" :key="index">
                <a href="#" class="text-gray-600 hover:underline">{{ tag }}</a>
              </li>
            </ul>
          </div>

          <div class="bg-white p-4 rounded-lg shadow-sm">
            <h3 class="text-xl font-semibold mb-4">Who to Follow</h3>
            <ul class="space-y-2">
              <li v-for="(person, index) in people" :key="index">
                <a href="#" class="text-gray-600 hover:underline">{{ person }}</a>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </main>


  </div>
</template>

<script>
import axios from 'axios';

export default {
  data() {
    return {
      articles: [],
      tags: [],
      people: []
    };
  },
  mounted() {
    this.fetchArticles();
    this.fetchTags();
    this.fetchPeople();
  },
  methods: {
    async fetchArticles() {
      try {
        const response = await axios.get('/api/articles');
        this.articles = response.data.map(article => ({
          id: article.id,
          title: article.title,
          content: article.content,
          image: article.photo || 'https://via.placeholder.com/600x400',
          tags: article.tags
        }));
      } catch (error) {
        console.error('Error fetching articles:', error);
      }
    },
    async fetchTags() {
      try {
        const response = await axios.get('/api/tags');
        this.tags = response.data;
      } catch (error) {
        console.error('Error fetching tags:', error);
      }
    },
    async fetchPeople() {
      try {
        const response = await axios.get('/api/people');
        this.people = response.data;
      } catch (error) {
        console.error('Error fetching people:', error);
      }
    }
  }
};
</script>


<style scoped>


.font-poppins {
  font-family: 'Poppins', sans-serif;
}
</style>
