<template>
  <div class="relative">
    <!-- TipTap Editor with underline -->
    <div class="border-b border-gray-200 pb-4 mb-4">
      <editor-content :editor="editor" class="prose max-w-none focus:outline-none" />
    </div>
    
    <!-- Action Buttons -->
    <div class="absolute -left-8 top-0 opacity-0 group-hover:opacity-100 transition flex flex-col space-y-1">
      <!-- History Button (sekarang di atas/kiri) -->
      <button
        @click="fetchHistory"
        class="p-1 text-gray-400 hover:text-gray-600"
        title="View history"
      >
        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
          <path d="M10 12a2 2 0 100-4 2 2 0 000 4z" />
          <path fill-rule="evenodd" d="M.458 10C1.732 5.943 5.522 3 10 3s8.268 2.943 9.542 7c-1.274 4.057-5.064 7-9.542 7S1.732 14.057.458 10zM14 10a4 4 0 11-8 0 4 4 0 018 0z" clip-rule="evenodd" />
        </svg>
      </button>
      
      <!-- Delete Button -->
      <button
        @click="handleDelete"
        class="p-1 text-gray-400 hover:text-gray-600"
        title="Delete block"
      >
        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
          <path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd" />
        </svg>
      </button>
    </div>
    
    <!-- Autosave Status Indicator - Selalu muncul di kanan form -->
    <div class="absolute -right-8 top-0 flex items-center text-sm">
      <!-- Status tersimpan -->
      <div v-if="isSaved" class="flex items-center text-green-600">
        <svg class="h-4 w-4 mr-1" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
        </svg>
        Tersimpan
      </div>
    </div>
    
    <!-- History Modal -->
    <div v-if="showHistoryModal" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div class="bg-white rounded-lg p-6 w-3/4 max-h-3/4 overflow-y-auto">
        <h2 class="text-xl font-bold mb-4">Paragraph History</h2>
        <div v-if="history.length > 0" class="space-y-4">
          <div v-for="draft in history" :key="draft.id" class="border rounded p-3">
            <p class="text-sm text-gray-500">Saved at: {{ formatDate(draft.created_at) }}</p>
            <div v-html="draft.data.text" class="mt-2 text-gray-800"></div>
            <button
              @click="restoreDraft(draft.id)"
              class="mt-2 px-3 py-1 bg-green-500 text-white rounded hover:bg-green-600"
            >
              Restore
            </button>
          </div>
        </div>
        <p v-else class="text-gray-500">No history available for this paragraph.</p>
        <button
          @click="showHistoryModal = false"
          class="mt-4 px-4 py-2 bg-gray-800 text-white rounded hover:bg-gray-700"
        >
          Close
        </button>
      </div>
    </div>
  </div>
</template>

<script>
import { Editor, EditorContent } from '@tiptap/vue-3';
import StarterKit from '@tiptap/starter-kit';
import { ref, watch, onMounted } from 'vue';
import axios from '../../../../../axios';
import AutoSaveService from './write-autosave.js';

export default {
  components: {
    EditorContent,
  },
  props: {
    modelValue: {
      type: Object,
      required: true,
    },
    blockId: {
      type: String,
      required: true,
    },
    articleId: {
      type: [String, Number],
      default: null,
    },
    blockOrder: {
      type: Number,
      required: true,
    },
  },
  emits: ['update:modelValue', 'delete'],
  setup(props, { emit }) {
    const editor = new Editor({
      content: props.modelValue.text || '',
      extensions: [
        StarterKit,
      ],
      onUpdate: () => {
        const newText = editor.getHTML();
        emit('update:modelValue', {
          ...props.modelValue,
          text: newText,
        });
        
        // Trigger individual block autosave
        AutoSaveService.scheduleBlockAutosave(
          props.articleId,
          props.blockId,
          { text: newText },
          'paragraph',
          props.blockOrder,
          null,
          (result) => {
            console.log(`Paragraph block ${props.blockId} autosaved`);
            // Update draftId dan paragraphId dari backend response
            if (result.draftId) {
              emit('update:modelValue', {
                ...props.modelValue,
                text: newText,
                draftId: result.draftId,
                paragraphId: result.paragraphId
              });
            }
          },
          (error) => {
            console.error('Paragraph autosave error:', error);
          }
        );
      },
    });

    // Watch for external changes to modelValue
    watch(() => props.modelValue.text, (newValue) => {
      const isSame = editor.getHTML() === newValue;
      if (!isSame) {
        editor.commands.setContent(newValue || '', false);
      }
    });
    
    // Status saving - hanya tampilkan status tersimpan, hilang setelah 1 detik
    const isSaved = ref(false);
    
    // Fungsi untuk menampilkan status tersimpan dan menyembunyikannya setelah 1 detik
    const showSavedStatus = () => {
      isSaved.value = true;
      setTimeout(() => {
        isSaved.value = false;
      }, 1000);
    };
    
    // Watch perubahan modelValue untuk simulasi penyimpanan
    watch(() => props.modelValue, () => {
      // Simulasi penyimpanan selesai setelah delay sesuai draftAutosaveDelay di write-autosave.js
      setTimeout(() => {
        showSavedStatus();
      }, 5000);
    }, { deep: true });
    
    const showHistoryModal = ref(false);
    const history = ref([]);
    
    const fetchHistory = async () => {
      try {
        const response = await axios.get(`/api/paragraphs/temp/${props.blockId}/versions`);
        if (response.data) {
          history.value = response.data;
          showHistoryModal.value = true;
        } else {
          alert('No history found for this paragraph.');
        }
      } catch (error) {
        console.error('Error fetching paragraph history:', error);
        alert('Failed to load history: ' + error.message);
      }
    };
    
    const restoreDraft = async (version) => {
      try {
        const response = await axios.post(`/api/paragraphs/temp/${props.blockId}/versions/${version}/restore`);
        if (response.data && response.data.history) {
          emit('update:modelValue', {
            ...props.modelValue,
            text: response.data.history.data.text
          });
          showHistoryModal.value = false;
          alert('Version restored successfully!');
        } else {
          alert('Failed to restore version: Invalid response');
        }
      } catch (error) {
        console.error('Error restoring version:', error);
        alert('Failed to restore version: ' + error.message);
      }
    };
    
    const formatDate = (dateString) => {
      const date = new Date(dateString);
      return date.toLocaleString();
    };

    // Handle delete - hanya emit ke parent, parent yang handle API call
    const handleDelete = () => {
      if (confirm('Are you sure you want to delete this paragraph?')) {
        // Emit delete ke parent, parent yang akan handle API call dan IndexedDB update
        emit('delete');
      }
    };

    return { 
      editor, 
      showHistoryModal, 
      history, 
      fetchHistory, 
      restoreDraft, 
      formatDate, 
      isSaved,
      handleDelete
    };
  },
  beforeUnmount() {
    this.editor?.destroy();
  },
};
</script>
