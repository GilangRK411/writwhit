<template>
    <div class="relative border border-gray-200 rounded-lg p-4">
      <!-- Image Upload/Display -->
      <div v-if="!modelValue.url" class="flex flex-col items-center justify-center py-8">
        <input 
          type="file" 
          @change="handleImageUpload"
          accept="image/*"
          class="hidden"
          ref="fileInput"
        />
        <button
          @click="$refs.fileInput.click()"
          class="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50 transition flex items-center"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 mr-2" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M4 3a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V5a2 2 0 00-2-2H4zm12 12H4l4-8 3 6 2-4 3 6z" clip-rule="evenodd" />
          </svg>
          Upload Image
        </button>
      </div>
      
      <div v-else>
        <img :src="modelValue.url" class="w-full h-auto rounded-lg mb-4" />
        <input
          v-model="modelValue.caption"
          placeholder="Add a caption..."
          class="w-full text-sm text-gray-600 outline-none placeholder-gray-400 border-t border-gray-100 pt-2"
          @input="handleInput('caption', $event.target.value)"
        />
        <input
          v-if="modelValue.type === 'image'"
          v-model="modelValue.alt"
          placeholder="Alt text..."
          class="w-full text-sm text-gray-600 outline-none placeholder-gray-400 border-t border-gray-100 pt-2"
          @input="handleInput('alt', $event.target.value)"
        />
      </div>
      
      <!-- Action Buttons -->
      <div class="absolute -left-8 top-0 opacity-0 group-hover:opacity-100 transition flex flex-col space-y-1">
        <!-- History Button -->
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
      
      <!-- Autosave Status Indicator -->
      <div class="absolute -right-8 top-0 flex items-center text-sm">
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
          <h2 class="text-xl font-bold mb-4">Image Block History</h2>
          <div v-if="history.length > 0" class="space-y-4">
            <div v-for="draft in history" :key="draft.id" class="border rounded p-3">
              <p class="text-sm text-gray-500">Saved at: {{ formatDate(draft.created_at) }}</p>
              <div class="mt-2">
                <img v-if="draft.data.url" :src="draft.data.url" class="w-32 h-auto rounded" />
                <p v-if="draft.data.caption" class="text-gray-800">{{ draft.data.caption }}</p>
              </div>
              <button
                @click="restoreDraft(draft.id)"
                class="mt-2 px-3 py-1 bg-green-500 text-white rounded hover:bg-green-600"
              >
                Restore
              </button>
            </div>
          </div>
          <p v-else class="text-gray-500">No history available for this image block.</p>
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
  import { ref, watch } from 'vue';
  import axios from '../../../../../axios';
  import AutoSaveService from './write-autosave.js';
  
  export default {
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
      const handleImageUpload = (event) => {
        const file = event.target.files[0];
        if (!file) return;
  
        // Create a local URL for preview
        const url = URL.createObjectURL(file);
        console.log('ImageBlock: file selected', file);
        const newData = {
          ...props.modelValue,
          url,
          file, // Store the file object for upload to backend
        };
        emit('update:modelValue', newData);
        
        // Trigger individual block autosave for image upload
        AutoSaveService.scheduleBlockAutosave(
          props.articleId,
          props.blockId,
          newData,
          'image',
          props.blockOrder,
          null,
          (result) => {
            console.log(`Image block ${props.blockId} autosaved`);
            // Update dengan data dari backend
            const updatedData = { ...newData };
            if (result.draftId) {
              updatedData.draftId = result.draftId;
              updatedData.paragraphId = result.paragraphId;
            }
            if (result.data && result.data.url) {
              updatedData.url = result.data.url;
              // Hapus file object setelah berhasil upload
              delete updatedData.file;
            }
            emit('update:modelValue', updatedData);
          },
          (error) => {
            console.error('Image autosave error:', error);
          }
        );
      };
      
      // Handler untuk semua input agar property file tidak hilang
      const handleInput = (key, value) => {
        const newValue = {
          ...props.modelValue,
          [key]: value,
        };
        if (props.modelValue.file) {
          newValue.file = props.modelValue.file;
        }
        console.log('ImageBlock: emit update with file?', !!newValue.file, newValue);
        emit('update:modelValue', newValue);
        
        // Trigger individual block autosave for input changes
        AutoSaveService.scheduleBlockAutosave(
          props.articleId,
          props.blockId,
          newValue,
          'image',
          props.blockOrder,
          null,
          (result) => {
            console.log(`Image block ${props.blockId} input autosaved`);
            // Update draftId dan paragraphId jika ada
            if (result.draftId) {
              emit('update:modelValue', {
                ...newValue,
                draftId: result.draftId,
                paragraphId: result.paragraphId
              });
            }
          },
          (error) => {
            console.error('Image input autosave error:', error);
          }
        );
      };
      
      // Status saving
      const isSaved = ref(false);
      
      const showSavedStatus = () => {
        isSaved.value = true;
        setTimeout(() => {
          isSaved.value = false;
        }, 1000);
      };
      
      watch(() => props.modelValue, () => {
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
            alert('No history found for this image block.');
          }
        } catch (error) {
          console.error('Error fetching image block history:', error);
          alert('Failed to load history: ' + error.message);
        }
      };
      
      const restoreDraft = async (version) => {
        try {
          const response = await axios.post(`/api/paragraphs/temp/${props.blockId}/versions/${version}/restore`);
          if (response.data && response.data.history) {
            emit('update:modelValue', {
              ...props.modelValue,
              url: response.data.history.data.url,
              caption: response.data.history.data.caption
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
        if (confirm('Are you sure you want to delete this image?')) {
          // Emit delete ke parent, parent yang akan handle API call dan IndexedDB update
          emit('delete');
        }
      };

      return {
        handleImageUpload,
        handleInput,
        isSaved,
        showHistoryModal,
        history,
        fetchHistory,
        restoreDraft,
        formatDate,
        handleDelete,
      };
    },
  };
  </script>
