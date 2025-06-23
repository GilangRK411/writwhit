<template>
  <div>
    <div class="flex justify-between items-center mb-6">
      <h2 class="text-xl font-bold text-gray-900">Table of Content</h2>
      <button
        @click="showAddArcModal = true"
        class="px-4 py-2 bg-gray-900 text-white rounded-md hover:bg-gray-800 transition text-sm font-medium flex items-center"
      >
        <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"></path>
        </svg>
        Add Arc
      </button>
    </div>

    <div v-if="story.arcs.length === 0" class="text-center py-12 bg-gray-50 rounded-lg border border-gray-200">
      <svg class="w-12 h-12 mx-auto text-gray-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
      </svg>
      <h3 class="text-lg font-medium text-gray-900 mb-2">No Arcs Added</h3>
      <p class="text-gray-500 mb-4">Add arcs to organize your story into meaningful sections.</p>
      <button
        @click="showAddArcModal = true"
        class="px-4 py-2 bg-gray-900 text-white rounded-md hover:bg-gray-800 transition text-sm font-medium"
      >
        Add Your First Arc
      </button>
    </div>

    <div v-else class="space-y-4">
      <div v-for="(arc, arcIndex) in story.arcs" :key="arc.id" class="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div class="p-4">
          <div class="flex justify-between items-center mb-4">
            <div class="flex items-center">
              <button
                @click="toggleArc(arcIndex)"
                class="mr-2 text-gray-500 hover:text-gray-700"
              >
                <svg
                  class="w-5 h-5 transform transition-transform"
                  :class="{ 'rotate-90': arc.isExpanded }"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path>
                </svg>
              </button>
              <div>
                <h3 class="text-lg font-medium text-gray-900">{{ arc.title }}</h3>
                <p class="text-sm text-gray-500 mt-1">{{ arc.summary }}</p>
              </div>
            </div>
            <div class="flex items-center space-x-2">
              <button
                @click="editArc(arcIndex)"
                class="text-gray-500 hover:text-gray-700"
              >
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path>
                </svg>
              </button>
              <button
                @click="deleteArc(arcIndex)"
                class="text-gray-500 hover:text-gray-700"
              >
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                </svg>
              </button>
            </div>
          </div>

          <!-- Chapters and Drafts List -->
          <div v-if="arc.isExpanded" class="ml-7 space-y-3">
            <!-- Published Chapters Section -->
            <div v-if="arc.chapters && arc.chapters.length > 0">
              <h4 class="text-sm font-medium text-gray-700 mb-2">Published Chapters</h4>
              <div class="space-y-2">
                <div
                  v-for="(chapter, chapterIndex) in arc.chapters"
                  :key="chapter.id"
                  class="flex items-center justify-between p-3 bg-green-50 border border-green-200 rounded-lg"
                >
                  <div class="flex items-center">
                    <svg class="w-4 h-4 text-green-600 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                    </svg>
                    <span class="text-sm font-medium text-gray-900">{{ chapter.title }}</span>
                  </div>
                  <div class="flex items-center space-x-2">
                    <button
                      @click="editChapter(arcIndex, chapterIndex)"
                      class="text-gray-500 hover:text-gray-700"
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path>
                      </svg>
                    </button>
                    <button
                      @click="deleteChapter(arcIndex, chapterIndex)"
                      class="text-gray-500 hover:text-gray-700"
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Drafts Section -->
            <div v-if="arc.drafts && arc.drafts.length > 0">
              <h4 class="text-sm font-medium text-gray-700 mb-2">Drafts</h4>
              <div class="space-y-2">
                <div
                  v-for="(draft, draftIndex) in arc.drafts"
                  :key="draft.id"
                  class="flex items-center justify-between p-3 bg-yellow-50 border border-yellow-200 rounded-lg"
                >
                  <div class="flex items-center">
                    <svg class="w-4 h-4 text-yellow-600 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path>
                    </svg>
                    <div>
                      <span class="text-sm font-medium text-gray-900">{{ draft.title }}</span>
                      <p class="text-xs text-gray-500 mt-1">Created: {{ formatDate(draft.created_at) }}</p>
                    </div>
                  </div>
                  <div class="flex items-center space-x-2">
                    <button
                      @click="editDraft(arcIndex, draftIndex)"
                      class="text-gray-500 hover:text-gray-700"
                      title="Edit Draft"
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path>
                      </svg>
                    </button>
                    <button
                      @click="deleteDraft(arcIndex, draftIndex)"
                      class="text-gray-500 hover:text-gray-700"
                      title="Delete Draft"
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Empty State -->
            <div v-if="(!arc.chapters || arc.chapters.length === 0) && (!arc.drafts || arc.drafts.length === 0)" class="text-center py-4 bg-gray-50 rounded-lg">
              <p class="text-gray-500 mb-2">No chapters or drafts in this arc yet</p>
              <button
                @click="addChapter(arcIndex)"
                class="text-sm text-gray-600 hover:text-gray-900 flex items-center mx-auto"
              >
                <svg class="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"></path>
                </svg>
                Create a Chapter
              </button>
            </div>

            <!-- Add Chapter Button -->
            <div v-if="(arc.chapters && arc.chapters.length > 0) || (arc.drafts && arc.drafts.length > 0)">
              <button
                @click="addChapter(arcIndex)"
                class="text-sm text-gray-600 hover:text-gray-900 flex items-center"
              >
                <svg class="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"></path>
                </svg>
                Add Chapter
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Add/Edit Arc Modal -->
    <div v-if="showAddArcModal" class="fixed inset-0 bg-gray-500 bg-opacity-75 flex items-center justify-center">
      <div class="bg-white rounded-lg p-6 max-w-md w-full">
        <h3 class="text-lg font-medium text-gray-900 mb-4">
          {{ editingArcIndex === null ? 'Add New Arc' : 'Edit Arc' }}
        </h3>
        <div class="space-y-4">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Arc Title</label>
            <input
              v-model="arcForm.title"
              type="text"
              class="w-full px-3 py-2 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-gray-400"
              placeholder="Enter arc title"
            >
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Summary</label>
            <textarea
              v-model="arcForm.summary"
              rows="3"
              class="w-full px-3 py-2 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-gray-400"
              placeholder="Enter arc summary"
            ></textarea>
          </div>
        </div>
        <div class="mt-6 flex justify-end space-x-3">
          <button
            @click="showAddArcModal = false"
            class="px-4 py-2 text-sm font-medium text-gray-700 hover:text-gray-900"
          >
            Cancel
          </button>
          <button
            @click="saveArc"
            class="px-4 py-2 bg-gray-900 text-white rounded-md hover:bg-gray-800 transition text-sm font-medium"
          >
            {{ editingArcIndex === null ? 'Add Arc' : 'Save Changes' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, onMounted } from 'vue';
import axios from '../../../../../axios';
import { useRouter, useRoute } from 'vue-router';

export default {
  props: {
    story: {
      type: Object,
      required: true
    }
  },
  emits: ['update:story'],
  setup(props, { emit }) {
    const router = useRouter();
    const route = useRoute();
    const showAddArcModal = ref(false);
    const editingArcIndex = ref(null);
    const arcForm = ref({
      title: '',
      summary: ''
    });

    const formatDate = (dateString) => {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    };

    const toggleArc = (index) => {
      if (!props.story.arcs[index].isExpanded) {
        props.story.arcs[index].isExpanded = true;
      } else {
        props.story.arcs[index].isExpanded = false;
      }
      emit('update:story', props.story);
    };

    const addArc = () => {
      editingArcIndex.value = null;
      arcForm.value = {
        title: '',
        summary: ''
      };
      showAddArcModal.value = true;
    };

    const editArc = (index) => {
      editingArcIndex.value = index;
      arcForm.value = {
        title: props.story.arcs[index].title,
        summary: props.story.arcs[index].summary
      };
      showAddArcModal.value = true;
    };

    const saveArc = async () => {
      try {
        if (editingArcIndex.value === null) {
          // Add new arc
          const response = await axios.post(`/api/books/${props.story.id}/arcs`, arcForm.value);
          props.story.arcs.push({
            ...response.data,
            isExpanded: true,
            chapters: [],
            drafts: []
          });
        } else {
          // Update existing arc
          const response = await axios.put(
            `/api/books/${props.story.id}/arcs/${props.story.arcs[editingArcIndex.value].id}`,
            arcForm.value
          );
          props.story.arcs[editingArcIndex.value] = {
            ...props.story.arcs[editingArcIndex.value],
            ...response.data
          };
        }
        showAddArcModal.value = false;
        emit('update:story', props.story);
      } catch (error) {
        console.error('Error saving arc:', error);
        alert(`Failed to save arc: ${error.response?.data?.message || error.message}`);
      }
    };

    const deleteArc = async (index) => {
      if (!confirm('Are you sure you want to delete this arc?')) return;

      try {
        await axios.delete(`/api/books/${props.story.id}/arcs/${props.story.arcs[index].id}`);
        props.story.arcs.splice(index, 1);
        emit('update:story', props.story);
      } catch (error) {
        console.error('Error deleting arc:', error);
        alert(`Failed to delete arc: ${error.response?.data?.message || error.message}`);
      }
    };

    const addChapter = (arcIndex) => {
      const arc = props.story.arcs[arcIndex];
      // Use 'new' as chapterId for creating new chapter
      window.location.href = `/create-a/${arc.id}/chapter`;
    };

    const editChapter = (arcIndex, chapterIndex) => {
      const chapter = props.story.arcs[arcIndex].chapters[chapterIndex];
      // Implement chapter editing logic for published chapters
      console.log('Edit published chapter:', arcIndex, chapterIndex);
    };

    const deleteChapter = async (arcIndex, chapterIndex) => {
      if (!confirm('Are you sure you want to delete this chapter?')) return;

      try {
        const chapter = props.story.arcs[arcIndex].chapters[chapterIndex];
        await axios.delete(`/api/books/${props.story.id}/arcs/${props.story.arcs[arcIndex].id}/chapters/${chapter.id}`);
        props.story.arcs[arcIndex].chapters.splice(chapterIndex, 1);
        emit('update:story', props.story);
      } catch (error) {
        console.error('Error deleting chapter:', error);
        alert(`Failed to delete chapter: ${error.response?.data?.message || error.message}`);
      }
    };

    const editDraft = (arcIndex, draftIndex) => {
      const draft = props.story.arcs[arcIndex].drafts[draftIndex];
      // Redirect to draft editing page
      window.location.href = `/create-a/${props.story.arcs[arcIndex].id}/chapter/${draft.id}`;
    };

    const deleteDraft = async (arcIndex, draftIndex) => {
      if (!confirm('Are you sure you want to delete this draft?')) return;

      try {
        const draft = props.story.arcs[arcIndex].drafts[draftIndex];
        await axios.delete(`/api/books/${props.story.id}/arcs/${props.story.arcs[arcIndex].id}/drafts/${draft.id}`);
        props.story.arcs[arcIndex].drafts.splice(draftIndex, 1);
        emit('update:story', props.story);
      } catch (error) {
        console.error('Error deleting draft:', error);
        alert(`Failed to delete draft: ${error.response?.data?.message || error.message}`);
      }
    };

    onMounted(async () => {
      try {
        const response = await axios.get(`/api/books/${props.story.id}/arcs`);
        if (response.data && response.data.arcs && Array.isArray(response.data.arcs)) {
          props.story.arcs = response.data.arcs.map(arc => ({
            ...arc,
            isExpanded: false,
            chapters: [],
            drafts: []
          }));

          // Check if there's an arc parameter in the URL
          if (route.query.arc) {
            const arcIndex = props.story.arcs.findIndex(arc => arc.id === parseInt(route.query.arc));
            if (arcIndex !== -1) {
              props.story.arcs[arcIndex].isExpanded = true;
            }
          }

          // Fetch chapters and drafts for each arc
          for (const arc of props.story.arcs) {
            try {
              const chaptersResponse = await axios.get(`/api/books/${props.story.id}/arcs/${arc.id}/chapters?includeDrafts=true`);
              
              // Handle chapters (published)
              if (chaptersResponse.data && Array.isArray(chaptersResponse.data.chapters)) {
                arc.chapters = chaptersResponse.data.chapters;
              }
              
              // Handle drafts
              if (chaptersResponse.data && Array.isArray(chaptersResponse.data.drafts)) {
                arc.drafts = chaptersResponse.data.drafts;
              }
            } catch (error) {
              console.error(`Error fetching chapters for arc ${arc.id}:`, error);
            }
          }

          emit('update:story', props.story);
        }
      } catch (error) {
        console.error('Error fetching arcs:', error);
      }
    });

    return {
      showAddArcModal,
      editingArcIndex,
      arcForm,
      toggleArc,
      addArc,
      editArc,
      saveArc,
      deleteArc,
      addChapter,
      editChapter,
      deleteChapter,
      editDraft,
      deleteDraft,
      formatDate,
      story: props.story
    };
  }
};
</script>