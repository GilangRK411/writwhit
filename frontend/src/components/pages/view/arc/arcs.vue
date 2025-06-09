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

    <!-- Create Chapter Modal -->
    <div v-if="showCreateChapterModal" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div class="bg-white rounded-lg w-full max-w-md p-6">
        <div class="flex justify-between items-center mb-4">
          <h3 class="text-lg font-medium text-gray-900">Create New Chapter in {{ selectedArc?.title }}</h3>
          <button @click="showCreateChapterModal = false" class="text-gray-400 hover:text-gray-500">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <form @submit.prevent="createChapter">
          <div class="space-y-4">
            <div>
              <label for="chapter-title" class="block text-sm font-medium text-gray-700 mb-1">Title</label>
              <input 
                id="chapter-title" 
                v-model="newChapter.title" 
                type="text" 
                required 
                class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent"
              >
            </div>
            <div>
              <label for="chapter-content" class="block text-sm font-medium text-gray-700 mb-1">Content</label>
              <textarea 
                id="chapter-content" 
                v-model="newChapter.content" 
                rows="5" 
                required 
                class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent"
              ></textarea>
            </div>
          </div>
          <div class="mt-6 flex justify-end gap-3">
            <button 
              type="button" 
              @click="showCreateChapterModal = false" 
              class="px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
            >
              Cancel
            </button>
            <button 
              type="submit" 
              class="px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-gray-900 hover:bg-gray-800"
            >
              Create Chapter
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Arcs List with Dropdown Chapters -->
    <div class="grid gap-4">
      <div 
        v-for="arc in localArcs" 
        :key="arc.id" 
        class="bg-white border border-gray-100 rounded-lg hover:shadow-sm transition-shadow"
      >
        <!-- Arc Header -->
        <div 
          @click="toggleArc(arc.id)"
          class="p-5 cursor-pointer flex justify-between items-start"
        >
          <div>
            <h3 class="font-medium text-gray-900 mb-1">{{ arc.title }}</h3>
            <p class="text-gray-500 text-sm line-clamp-2">{{ arc.summary }}</p>
          </div>
          <div class="flex items-center gap-2">
            <div class="text-xs text-gray-400">{{ arc.chapters_count || 0 }} chapters</div>
            <svg 
              xmlns="http://www.w3.org/2000/svg" 
              class="h-4 w-4 text-gray-400 transition-transform duration-200" 
              :class="{ 'rotate-180': expandedArcs.includes(arc.id) }"
              fill="none" 
              viewBox="0 0 24 24" 
              stroke="currentColor"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
            </svg>
          </div>
        </div>

        <!-- Chapters Dropdown -->
        <div 
          v-if="expandedArcs.includes(arc.id)"
          class="border-t border-gray-100 px-5 pb-3 pt-2"
        >
          <div class="flex justify-between items-center mb-3 mt-1">
            <h4 class="text-sm font-medium text-gray-700">Chapters</h4>
            <button 
              v-if="isOwner" 
              @click.stop="openCreateChapterModal(arc.id)"
              class="flex items-center gap-1 text-xs bg-gray-100 text-gray-700 px-2 py-1 rounded hover:bg-gray-200 transition-colors"
            >
              <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
              </svg>
              New Chapter
            </button>
          </div>

          <div class="space-y-2">
            <div 
              v-for="chapter in getChaptersForArc(arc.id)" 
              :key="chapter.id"
              class="p-3 border border-gray-100 rounded hover:bg-gray-50 cursor-pointer text-sm"
            >
              <div class="flex justify-between items-center">
                <h5 class="font-medium text-gray-900">{{ chapter.title }}</h5>
                <span class="text-xs text-gray-400">{{ chapter.words_count || 0 }} words</span>
              </div>
              <p class="text-gray-500 mt-1 line-clamp-2">{{ chapter.content }}</p>
            </div>

            <div 
              v-if="getChaptersForArc(arc.id).length === 0" 
              class="bg-gray-50 rounded p-3 text-center text-sm text-gray-500"
            >
              No chapters yet
              <button 
                v-if="isOwner" 
                @click.stop="openCreateChapterModal(arc.id)"
                class="mt-1 text-xs text-gray-700 hover:text-gray-900 underline"
              >
                Create first chapter
              </button>
            </div>
          </div>
        </div>
      </div>

      <div v-if="localArcs.length === 0" class="bg-gray-50 rounded-lg p-6 text-center">
        <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8 mx-auto text-gray-300 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
        <p class="text-gray-500">No arcs yet</p>
        <button 
          v-if="isOwner" 
          @click="showCreateArcModal = true"
          class="mt-2 text-sm text-gray-900 hover:text-gray-700 underline"
        >
          Create First Arc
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

const emit = defineEmits(['arc-created', 'arcs-updated', 'chapter-created']);

// State
const showCreateArcModal = ref(false);
const showCreateChapterModal = ref(false);
const newArc = ref({ title: '', summary: '' });
const newChapter = ref({ title: '', content: '' });
const localArcs = ref(props.arcs || []);
const expandedArcs = ref([]);
const allChapters = ref([]);
const currentArcIdForChapter = ref(null);

// Methods
const toggleArc = async (arcId) => {
  if (expandedArcs.value.includes(arcId)) {
    expandedArcs.value = expandedArcs.value.filter(id => id !== arcId);
  } else {
    expandedArcs.value.push(arcId);
    if (!allChapters.value.some(c => c.arcs_id === arcId)) {
      await fetchChapters(arcId);
    }
  }
};

const openCreateChapterModal = (arcId) => {
  currentArcIdForChapter.value = arcId;
  showCreateChapterModal.value = true;
};

const getChaptersForArc = (arcId) => {
  return allChapters.value.filter(chapter => chapter.arcs_id === arcId);
};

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

const createChapter = async () => {
  try {
    const payload = {
      arcs_id: currentArcIdForChapter.value,
      title: newChapter.value.title,
      content: newChapter.value.content
    };
    const response = await axios.post(`/api/arcs/${currentArcIdForChapter.value}/chapters`, payload);
    emit('chapter-created', response.data.chapter);
    showCreateChapterModal.value = false;
    newChapter.value = { title: '', content: '' };
    
    // Refresh chapters for this arc
    await fetchChapters(currentArcIdForChapter.value);
    await fetchArcs(); // Refresh arc count
  } catch (err) {
    console.error('Error creating chapter:', err);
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

const fetchChapters = async (arcId) => {
  try {
    const response = await axios.get(`/api/arcs/${arcId}/chapters`);
    // Remove existing chapters for this arc if any
    allChapters.value = allChapters.value.filter(c => c.arcs_id !== arcId);
    // Add new chapters
    allChapters.value.push(...response.data.chapters);
  } catch (err) {
    console.error('Error fetching chapters:', err);
  }
};

// Watchers and Lifecycle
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
.cursor-pointer {
  cursor: pointer;
}
</style>