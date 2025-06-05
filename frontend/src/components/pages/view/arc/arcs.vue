<template>
  <div>
    <div class="flex justify-between items-center mb-6">
      <h2 class="text-xl font-bold text-gray-900">Story Arcs</h2>
      <button 
        v-if="isOwner" 
        @click="showCreateArcModal = true"
        class="flex items-center gap-1 text-sm bg-gray-900 text-white px-3 py-1.5 rounded-md hover:bg-gray-800 transition-colors"
      >
        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
        </svg>
        New Arc
      </button>
    </div>

    <!-- Create Arc Modal -->
    <div v-if="showCreateArcModal" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div class="bg-white rounded-lg w-full max-w-md p-6">
        <div class="flex justify-between items-center mb-4">
          <h3 class="text-lg font-medium text-gray-900">Create New Arc</h3>
          <button @click="showCreateArcModal = false" class="text-gray-400 hover:text-gray-500">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <form @submit.prevent="createArc">
          <div class="space-y-4">
            <div>
              <label for="arc-title" class="block text-sm font-medium text-gray-700 mb-1">Title</label>
              <input 
                id="arc-title" 
                v-model="newArc.title" 
                type="text" 
                required 
                class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent"
              >
            </div>
            <div>
              <label for="arc-summary" class="block text-sm font-medium text-gray-700 mb-1">Summary</label>
              <textarea 
                id="arc-summary" 
                v-model="newArc.summary" 
                rows="3" 
                required 
                class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent"
              ></textarea>
            </div>
          </div>
          <div class="mt-6 flex justify-end gap-3">
            <button 
              type="button" 
              @click="showCreateArcModal = false" 
              class="px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
            >
              Cancel
            </button>
            <button 
              type="submit" 
              class="px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-gray-900 hover:bg-gray-800"
            >
              Create Arc
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Arcs List -->
    <div class="grid gap-4">
      <div v-for="arc in localArcs" :key="arc.id" class="bg-white border border-gray-100 rounded-lg p-5 hover:shadow-sm transition-shadow">
        <div class="flex justify-between items-start">
          <div>
            <h3 class="font-medium text-gray-900 mb-1">{{ arc.title }}</h3>
            <p class="text-gray-500 text-sm line-clamp-2">{{ arc.summary }}</p>
          </div>
          <div class="text-xs text-gray-400">{{ arc.chapters }} chapters</div>
        </div>
      </div>
      <div v-if="localArcs.length === 0" class="bg-gray-50 rounded-lg p-8 text-center border border-gray-100">
        <svg xmlns="http://www.w3.org/2000/svg" class="h-10 w-10 mx-auto text-gray-300 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
        </svg>
        <p class="text-gray-500">No story arcs yet</p>
        <button 
          v-if="isOwner" 
          @click="showCreateArcModal = true"
          class="mt-3 text-sm text-gray-900 hover:text-gray-700 underline"
        >
          Create Now
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, watch } from 'vue';
import axios from '../../../../axios';


const props = defineProps({
  arcs: Array,
  isOwner: Boolean,
  bookId: [String, Number]
});

const emit = defineEmits(['arc-created', 'arcs-updated']);
const showCreateArcModal = ref(false);
const newArc = ref({ title: '', summary: '' });
const localArcs = ref(props.arcs || []);

const createArc = async () => {
  try {
    const payload = {
      books_id: props.bookId,
      title: newArc.value.title,
      summary: newArc.value.summary
    };
    const response = await axios.post(`/api/books/${props.bookId}/arcs`, payload);
    emit('arc-created', response.data.arc);
    showCreateArcModal.value = false;
    newArc.value = { title: '', summary: '' };
    fetchArcs(); 
  } catch (err) {
    console.error('Error creating arc:', err);
  }
};

const fetchArcs = async () => {
    try {
        const response = await axios.get(`/api/books/${props.bookId}/arcs`);
        localArcs.value = response.data.arcs;
        emit('arcs-updated', response.data.arcs);
    } catch (err) {
        console.error('Error fetching arcs:', err);
    }
};

watch(props.arcs, (newVal) => {
    localArcs.value = newVal || [];
});

onMounted(() => {
  fetchArcs();
});
</script>

<style scoped>
.line-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
