<template>
    <div class="min-h-screen bg-white text-gray-900">
      <!-- Header -->
      <header class="border-b border-gray-200 py-4 px-6">
        <h1 class="text-2xl font-bold">My Stories</h1>
      </header>
  
      <!-- Main Content -->
      <main class="container mx-auto px-4 py-8 max-w-5xl">
        <!-- Book Info Section -->
        <section v-if="book" class="mb-12">
          <div class="flex flex-col md:flex-row gap-8">
            <!-- Book Cover -->
            <div class="w-full md:w-1/4">
              <img 
                :src="book.coverUrl || 'https://via.placeholder.com/300x400'" 
                alt="Book Cover" 
                class="w-full h-auto rounded-lg shadow-md object-cover"
              />
            </div>
  
            <!-- Book Details -->
            <div class="w-full md:w-3/4">
              <h2 class="text-3xl font-bold mb-2">{{ book.title }}</h2>
              <p class="text-gray-600 mb-4">{{ book.summary }}</p>
  
              <!-- Stats -->
              <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                <div class="bg-gray-50 p-3 rounded-lg">
                  <p class="text-sm text-gray-500">Views</p>
                  <p class="text-xl font-semibold">{{ book.views || 0 }}</p>
                </div>
                <div class="bg-gray-50 p-3 rounded-lg">
                  <p class="text-sm text-gray-500">Rating</p>
                  <p class="text-xl font-semibold">{{ book.rating || '--' }}</p>
                </div>
                <div class="bg-gray-50 p-3 rounded-lg">
                  <p class="text-sm text-gray-500">Likes</p>
                  <p class="text-xl font-semibold">{{ book.likes || 0 }}</p>
                </div>
                <div class="bg-gray-50 p-3 rounded-lg">
                  <p class="text-sm text-gray-500">Comments</p>
                  <p class="text-xl font-semibold">{{ book.comments || 0 }}</p>
                </div>
              </div>
  
              <!-- Last Updated -->
              <p class="text-sm text-gray-500 mb-6">
                Last updated: {{ formatDate(book.updatedAt) }}
              </p>
  
              <!-- Action Buttons -->
              <div class="flex flex-wrap gap-3">
                <button 
                  v-if="hasArcs"
                  @click="continueWriting"
                  class="px-6 py-2 bg-black text-white rounded-md hover:bg-gray-800 transition"
                >
                  Continue Writing
                </button>
                <button 
                  @click="showArcForm = true"
                  class="px-6 py-2 border border-black text-black rounded-md hover:bg-gray-50 transition"
                >
                  {{ hasArcs ? 'Add New Arc' : 'Write Now' }}
                </button>
              </div>
            </div>
          </div>
        </section>
  
        <!-- Loading State -->
        <div v-else class="flex justify-center items-center h-64">
          <div class="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-black"></div>
        </div>
  
        <!-- Arcs Section -->
        <section v-if="book && arcs.length > 0" class="mb-12">
          <h3 class="text-xl font-semibold mb-4">Story Arcs</h3>
          <div class="grid gap-4">
            <div 
              v-for="arc in arcs" 
              :key="arc.id"
              class="border border-gray-200 rounded-lg p-4 hover:bg-gray-50 transition cursor-pointer"
              @click="selectArc(arc)"
            >
              <h4 class="font-medium text-lg">{{ arc.title }}</h4>
              <p class="text-gray-600 text-sm mt-1">{{ arc.summary }}</p>
            </div>
          </div>
        </section>
  
        <!-- Drafts Section -->
        <section v-if="book && drafts.length > 0" class="mb-12">
          <h3 class="text-xl font-semibold mb-4">Drafts</h3>
          <div class="grid gap-4">
            <div 
              v-for="draft in drafts" 
              :key="draft.id"
              class="border border-gray-200 rounded-lg p-4 hover:bg-gray-50 transition cursor-pointer"
              @click="continueDraft(draft)"
            >
              <h4 class="font-medium text-lg">{{ draft.title || 'Untitled Draft' }}</h4>
              <p class="text-gray-600 text-sm mt-1">Last edited: {{ formatDate(draft.updatedAt) }}</p>
            </div>
          </div>
        </section>
  
        <!-- New Arc Form Modal -->
        <div v-if="showArcForm" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div class="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 class="text-xl font-semibold mb-4">Create New Arc</h3>
            
            <form @submit.prevent="createNewArc">
              <div class="mb-4">
                <label for="arcTitle" class="block text-sm font-medium text-gray-700 mb-1">Arc Title</label>
                <input
                  id="arcTitle"
                  v-model="newArc.title"
                  type="text"
                  required
                  class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-black"
                />
              </div>
              
              <div class="mb-6">
                <label for="arcSummary" class="block text-sm font-medium text-gray-700 mb-1">Summary</label>
                <textarea
                  id="arcSummary"
                  v-model="newArc.summary"
                  rows="4"
                  required
                  class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-black"
                ></textarea>
              </div>
              
              <div class="flex justify-end gap-3">
                <button
                  type="button"
                  @click="showArcForm = false"
                  class="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  class="px-4 py-2 bg-black text-white rounded-md hover:bg-gray-800 transition"
                >
                  Create Arc
                </button>
              </div>
            </form>
          </div>
        </div>
      </main>
    </div>
  </template>
  
  <script>
    import { ref, onMounted } from 'vue';
    import { useRouter, useRoute } from 'vue-router';
    import axios from '../../../../axios';

    export default {
        setup() {
        const route = useRoute();
        const router = useRouter();
        const bookId = route.params.id; // Mengambil id dari URL /my-story/:id
        
        const book = ref(null);
        const arcs = ref([]);
        const drafts = ref([]);
        const showArcForm = ref(false);
        const newArc = ref({
            title: '',
            summary: ''
        });

        const hasArcs = ref(false);

        const fetchBookData = async () => {
            try {
                if (!bookId) {
                    console.error('Book ID tidak ditemukan');
                    return;
                }
                
                // Fetch book details
                const bookResponse = await axios.get(`/api/books/${bookId}`);
                if (!bookResponse.ok) throw new Error('Failed to fetch book');
                book.value = bookResponse.data;

                // Fetch arcs
                const arcsResponse = await axios.get(`/api/books/${bookId}/arcs`);
                if (!arcsResponse.ok) throw new Error('Failed to fetch arcs');
                arcs.value = arcsResponse.data;
                hasArcs.value = arcs.value.length > 0;

                // Fetch drafts
                const draftsResponse = await axios.get(`/api/books/${bookId}/drafts`);
                if (draftsResponse.ok) {
                    drafts.value = draftsResponse.data;
                }
            } catch (error) {
                console.error('Error fetching book data:', error);
            }
        };

      const formatDate = (dateString) => {
        if (!dateString) return '--';
        const options = { year: 'numeric', month: 'short', day: 'numeric' };
        return new Date(dateString).toLocaleDateString(undefined, options);
      };
  
      const createNewArc = async () => {
        try {
          const response = await axios.post(`/api/books/${props.bookId}/arcs`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              title: newArc.value.title,
              summary: newArc.value.summary
            })
          });
  
          if (response.ok) {
            const createdArc = await response.json();
            arcs.value.push(createdArc);
            showArcForm.value = false;
            newArc.value = { title: '', summary: '' };
            hasArcs.value = true;
            
            // Redirect to write page with the new arc
            router.push(`/write?book=${props.bookId}&arc=${createdArc.id}`);
          }
        } catch (error) {
          console.error('Error creating new arc:', error);
        }
      };
  
      const continueWriting = () => {
        if (arcs.value.length > 0) {
          // Redirect to write page with the first arc (or last edited)
          router.push(`/write?book=${props.bookId}&arc=${arcs.value[0].id}`);
        }
      };
  
      const selectArc = (arc) => {
        router.push(`/write?book=${props.bookId}&arc=${arc.id}`);
      };
  
      const continueDraft = (draft) => {
        router.push(`/write?book=${props.bookId}&draft=${draft.id}`);
      };
  
      onMounted(() => {
        fetchBookData();
      });
  
      return {
        book,
        arcs,
        drafts,
        showArcForm,
        newArc,
        hasArcs,
        formatDate,
        createNewArc,
        continueWriting,
        selectArc,
        continueDraft
      };
    }
  };
  </script>
  
  <style>
  /* Additional custom styles can be added here if needed */
  </style>