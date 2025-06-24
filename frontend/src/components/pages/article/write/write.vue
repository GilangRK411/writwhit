<template>
    <div class="min-h-screen bg-white text-gray-900">
      <!-- Header -->
      <header class="border-b border-gray-200 py-4">
        <div class="container mx-auto px-4 flex justify-between items-center">
          <div class="flex items-center space-x-4">
            <h1 class="text-xl font-bold">Modern Editor</h1>
            
            <!-- Autosave Status Indicator (only for save complete) -->
            <div class="flex items-center text-sm">
              <div v-if="autosaveStatus === 'saved'" class="flex items-center text-green-600">
                <svg class="h-4 w-4 mr-1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                  <path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd" />
                </svg>
                Save Complete {{ lastSaved }}
              </div>
              <div v-else-if="autosaveStatus === 'error'" class="flex items-center text-red-600">
                <svg class="h-4 w-4 mr-1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                  <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
                </svg>
                Error menyimpan
              </div>
            </div>
          </div>
          
          <button 
            @click="saveArticle"
            class="px-4 py-2 bg-black text-white rounded-md hover:bg-gray-800 transition"
          >
            Publish
          </button>
        </div>
      </header>
  
      <!-- Cover Photo Banner Section -->
      <div class="cover-banner relative w-full h-48 md:h-56 lg:h-64 overflow-hidden border-b border-gray-200">
        <!-- Cover Photo Display -->
        <div v-if="coverPhotoUrl" class="relative w-full h-full group">
          <img 
            :src="coverPhotoUrl" 
            alt="Cover Banner" 
            class="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
            :class="{ 'opacity-70': isUploadingCover }"
          />
          <!-- Dark Overlay for Better Button Visibility -->
          <div class="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-20 transition-all duration-300"></div>
          
          <!-- Upload Loading Overlay -->
          <div v-if="isUploadingCover" class="absolute inset-0 bg-black bg-opacity-30 flex items-center justify-center">
            <div class="bg-white rounded-full p-4 shadow-lg">
              <svg class="animate-spin h-6 w-6 text-blue-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            </div>
          </div>
          
          <!-- Control Buttons -->
          <div class="absolute top-3 right-3 md:top-4 md:right-4 flex gap-2 opacity-80 group-hover:opacity-100 transition-opacity">
            <!-- Change Photo Button -->
            <button
              @click="triggerCoverPhotoUpload"
              class="bg-black bg-opacity-50 hover:bg-opacity-70 text-white rounded-full p-2 md:p-2.5 backdrop-blur-sm transition-all duration-200 hover:scale-110 active:scale-95"
              title="Change Cover Photo"
              type="button"
            >
              <svg class="w-3.5 h-3.5 md:w-4 md:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path>
              </svg>
            </button>
            <!-- Remove Photo Button -->
            <button
              @click="removeCoverPhoto"
              class="bg-red-500 bg-opacity-80 hover:bg-opacity-90 text-white rounded-full p-2 md:p-2.5 backdrop-blur-sm transition-all duration-200 hover:scale-110 active:scale-95"
              title="Remove Cover Photo"
              type="button"
            >
              <svg class="w-3.5 h-3.5 md:w-4 md:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
              </svg>
            </button>
          </div>
        </div>
        
        <!-- Default State with Photo Icon -->
        <div v-else class="relative w-full h-full flex items-center justify-center">
          <!-- Background Pattern -->
          <div class="absolute inset-0 opacity-5">
            <div class="w-full h-full" style="background-image: radial-gradient(circle at 2px 2px, rgba(0,0,0,0.15) 1px, transparent 0); background-size: 20px 20px;"></div>
          </div>
          
          <div class="text-center z-10">
            <button
              @click="triggerCoverPhotoUpload"
              class="group text-gray-400 hover:text-gray-600 transition-all duration-300 transform hover:scale-105"
              type="button"
            >
              <!-- Icon Container -->
              <div class="bg-white rounded-full p-4 md:p-6 shadow-lg group-hover:shadow-xl transition-all duration-300 border border-gray-100">
                <svg class="w-8 h-8 md:w-12 md:h-12 text-gray-400 group-hover:text-gray-600 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path>
                </svg>
              </div>
            </button>
          </div>
        </div>

        <!-- Hidden File Input -->
        <input
          ref="coverPhotoInput"
          type="file"
          accept="image/*"
          @change="onCoverPhotoChange"
          class="hidden"
        />
      </div>

      <!-- Editor Container -->
      <div class="container mx-auto px-4 py-8 max-w-3xl">
        <!-- Title Editor -->
        <div class="mb-12">
          <input
            v-model="article.title"
            placeholder="Title..."
            class="w-full text-4xl font-bold outline-none placeholder-gray-400"
          />
        </div>
  
        <!-- Content Blocks -->
        <div class="space-y-6">
          <div 
            v-for="(block, index) in contentBlocks" 
            :key="block.id"
            class="relative group"
          >
            <!-- Block Content -->
            <div class="block-content">
              <ParagraphEditor 
                v-if="block.type === 'paragraph'"
                v-model="block.data"
                :block-id="block.id"
                :article-id="article.id"
                :block-order="index"
                @delete="deleteBlock(index)"
              />
              <ImageBlock 
                v-else-if="block.type === 'image'"
                v-model="block.data"
                :block-id="block.id"
                :article-id="article.id"
                :block-order="index"
                @delete="deleteBlock(index)"
              />

            </div>
          </div>
        </div>
      </div>
  
      <!-- Add Block Button (between blocks) - Now with dropdown -->
      <div class="flex justify-center my-4 opacity-0 group-hover:opacity-100 transition">
        <div class="relative">
          <button
            @click="showAddMenu = !showAddMenu"
            class="p-2 rounded-full bg-gray-100 hover:bg-gray-200 transition"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clip-rule="evenodd" />
            </svg>
          </button>
          
          <!-- Add Block Menu -->
          <div v-if="showAddMenu" class="absolute left-1/2 transform -translate-x-1/2 mt-2 w-48 bg-white rounded-md shadow-lg z-10 border border-gray-200">
            <div class="py-1">
              <button
                @click="addBlockAt(index + 1, 'paragraph'); showAddMenu = false"
                class="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
              >
                Paragraph
              </button>
              <button
                @click="addBlockAt(index + 1, 'image'); showAddMenu = false"
                class="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
              >
                Image
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Initial Add Block Button - Now with dropdown -->
      <div class="mt-8 flex justify-center">
        <div class="relative">
          <button
            @click="showInitialAddMenu = !showInitialAddMenu"
            class="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50 transition flex items-center"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 mr-2" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clip-rule="evenodd" />
            </svg>
            Add content
          </button>
          
          <!-- Initial Add Block Menu -->
          <div v-if="showInitialAddMenu" class="absolute left-1/2 transform -translate-x-1/2 mt-2 w-48 bg-white rounded-md shadow-lg z-10 border border-gray-200">
            <div class="py-1">
              <button
                @click="addBlock('paragraph'); showInitialAddMenu = false"
                class="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
              >
                Paragraph
              </button>
              <button
                @click="addBlock('image'); showInitialAddMenu = false"
                class="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
              >
                Image
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
</template>
  
  <script>
  import { ref, watch, onMounted, onUnmounted } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import ParagraphEditor from './extension/write-paragraph.vue';
  import ImageBlock from './extension/write-image-block.vue';
  import AutoSaveService from './extension/write-autosave.js';
  import axios from '../../../../axios';

  export default {
    components: {
      ParagraphEditor,
      ImageBlock
    },
    setup() {
      const route = useRoute();
      const router = useRouter();
      const showAddMenu = ref(false);
      const showInitialAddMenu = ref(false);
      const autosaveStatus = ref('idle'); // idle, saving, saved, error
      const lastSaved = ref(null);

      const article = ref({
        id: null,
        title: '',
        arcs_id: 1
      });

      const contentBlocks = ref([]);
      const coverPhoto = ref(null);
      const coverPhotoUrl = ref('');
      const coverPhotoInput = ref(null);
      const isUploadingCover = ref(false);

      // Generate unique ID for blocks
      const generateId = () => Math.random().toString(36).substr(2, 9);

      // Add a new block at the end
      const addBlock = (type = 'paragraph') => {
        contentBlocks.value.push({
          id: generateId(),
          type,
          data: type === 'paragraph' ? { text: '' } : type === 'image' ? { url: '', caption: '' } : {},
          order: contentBlocks.value.length
        });
      };

      // Add a new block at specific position
      const addBlockAt = (index, type = 'paragraph') => {
        contentBlocks.value.splice(index, 0, {
          id: generateId(),
          type,
          data: type === 'paragraph' ? { text: '' } : type === 'image' ? { url: '', caption: '' } : {},
          order: index
        });

        // Update order for all blocks
        contentBlocks.value.forEach((block, i) => {
          block.order = i;
        });
      };

      // Delete a block
      const deleteBlock = async (index) => {
        const blockToDelete = contentBlocks.value[index];
        
        try {
          // Hapus draft dari backend jika ada draftId
          if (blockToDelete.draftId) {
            await AutoSaveService.deleteBlockDraft(blockToDelete.draftId);
          }
          
          // Hapus dari array
          contentBlocks.value.splice(index, 1);
          
          // Update order for remaining blocks
          contentBlocks.value.forEach((block, i) => {
            block.order = i;
          });
          
          // Update IndexedDB dengan data terbaru setelah delete
          await AutoSaveService.saveToIndexedDB(
            article.value.id,
            article.value.title,
            article.value.arcs_id,
            contentBlocks.value,
            coverPhotoUrl.value
          );
          
          console.log(`Block deleted and IndexedDB updated`);
        } catch (error) {
          console.error('Error deleting block:', error);
          alert('Failed to delete block: ' + error.message);
        }
      };

      // Cover photo functions
      const triggerCoverPhotoUpload = () => {
        coverPhotoInput.value && coverPhotoInput.value.click();
      };

      const onCoverPhotoChange = (e) => {
        const file = e.target.files[0];
        if (file) {
          isUploadingCover.value = true;
          
          // Validate file size (max 5MB)
          if (file.size > 5 * 1024 * 1024) {
            alert('File size must be less than 5MB');
            isUploadingCover.value = false;
            return;
          }
          
          // Validate file type
          if (!file.type.startsWith('image/')) {
            alert('Please select a valid image file');
            isUploadingCover.value = false;
            return;
          }
          
          coverPhoto.value = file;
          coverPhotoUrl.value = URL.createObjectURL(file);
          
          // Trigger autosave immediately when cover photo changes
          isUploadingCover.value = false;
          triggerAutosave(); // Trigger autosave right after cover photo is set
        } else {
          coverPhoto.value = null;
          coverPhotoUrl.value = '';
          isUploadingCover.value = false;
        }
      };

      const removeCoverPhoto = () => {
        coverPhoto.value = null;
        coverPhotoUrl.value = '';
        isUploadingCover.value = false;
        if (coverPhotoInput.value) coverPhotoInput.value.value = '';
        
        // Trigger autosave when cover photo is removed
        triggerAutosave();
      };

      // Trigger autosave ketika ada perubahan (untuk title, cover photo, dan global changes)
      const triggerAutosave = () => {
        // Autosave untuk title, cover photo, dan semua content blocks (untuk IndexedDB)
        autosaveStatus.value = 'saving';
        
        console.log('Triggering autosave with arcs_id:', article.value.arcs_id);
        
        // PERBAIKAN: Kirim contentBlocks.value agar paragraph masuk ke IndexedDB
        AutoSaveService.scheduleDraftAutosave(
          article.value.id || null,
          article.value.title || '',
          contentBlocks.value, // Kirim semua blocks agar masuk ke IndexedDB
          article.value.arcs_id || null,
          (result) => {
            autosaveStatus.value = 'saved';
            lastSaved.value = new Date().toLocaleTimeString();
            
            // Update article ID jika baru dibuat
            if (!article.value.id && result.articleId) {
              article.value.id = result.articleId;
              // Update URL to include the article ID
              if (route.params.chapterId === 'new') {
                router.replace({
                  path: route.path.replace('/new', `/${result.articleId}`)
                });
              }
            }
          },
          (error) => {
            autosaveStatus.value = 'error';
            console.error('Autosave error:', error);
          },
          coverPhoto.value // Tambahkan cover photo ke autosave
        );
      };

      // Load draft ketika komponen dimount
      const loadDraft = async () => {
        try {
          // Check if we have an article ID in the route
          const articleId = route.params.chapterId !== 'new' ? parseInt(route.params.chapterId) : null;
          
          // Coba load dari IndexedDB dulu
          const localDraft = await AutoSaveService.getDraftFromIndexedDB(articleId);
          if (localDraft) {
            article.value.id = localDraft.articleId || null;
            article.value.title = localDraft.title || '';
            if (!route.params.arcId) {
              article.value.arcs_id = localDraft.arcsId || 1;
            }
            contentBlocks.value = localDraft.contentBlocks || [];
            // Load cover photo dari IndexedDB
            if (localDraft.coverPhotoUrl && localDraft.coverPhotoUrl.startsWith('http')) {
              coverPhotoUrl.value = localDraft.coverPhotoUrl;
            } else {
              coverPhotoUrl.value = '';
            }
            return;
          }

          // Jika tidak ada draft lokal, coba load dari backend (index autosave)
          // Ambil draft terbaru dari API index (GET /api/article/autosave)
          try {
            const response = await axios.get('/api/article/autosave');
            if (response.data && Array.isArray(response.data) && response.data.length > 0) {
              // Ambil draft terbaru
              const latestDraft = response.data[0];
              if (latestDraft) {
                article.value.id = latestDraft.article_id || null;
                article.value.title = latestDraft.title || '';
                if (!route.params.arcId) {
                  article.value.arcs_id = latestDraft.arcs_id || 1;
                }
                // Untuk contentBlocks, biarkan kosong (atau bisa fetch detail jika perlu)
                if (latestDraft.cover_photo && latestDraft.cover_photo.startsWith('http')) {
                  coverPhotoUrl.value = latestDraft.cover_photo;
                } else {
                  coverPhotoUrl.value = '';
                }
              }
            }
          } catch (err) {
            console.error('Error fetching autosave index:', err);
          }
        } catch (error) {
          console.error('Error loading draft:', error);
        }
      };

      // FIXED: Save article to API (Publish) - INI BARU MENGGUNAKAN ENDPOINT UTAMA
      const saveArticle = async () => {
        try {
          console.log('Publishing article with arcs_id:', article.value.arcs_id);
          
          // LANGKAH 1: Publish artikel utama
          const formData = new FormData();
          formData.append('title', article.value.title);
          formData.append('arcs_id', article.value.arcs_id);
          
          if (coverPhoto.value) {
            formData.append('cover_photo', coverPhoto.value);
          }
          
          let articleResponse;
          if (article.value.id) {
            // Update artikel yang sudah ada
            articleResponse = await axios.put(`/api/article/${article.value.id}`, formData, {
              headers: { 'Content-Type': 'multipart/form-data' }
            });
          } else {
            // Buat artikel baru
            articleResponse = await axios.post('/api/article', formData, {
              headers: { 'Content-Type': 'multipart/form-data' }
            });
          }

          const articleId = articleResponse.data.id;

          // LANGKAH 2: Publish paragraphs dari drafts ke paragraphs utama
          const publishPromises = contentBlocks.value.map(async (block, index) => {
            try {
              let response;
              
              if (block.paragraphId) {
                // Update paragraph yang sudah ada
                response = await axios.put(`/api/paragraphs/${block.paragraphId}`, {
                  data: block.data,
                  type: block.type,
                  order: index
                });
              } else {
                // Buat paragraph baru
                response = await axios.post('/api/paragraphs', {
                  article_id: articleId,
                  type: block.type,
                  data: block.data,
                  order: index
                });
                // Update block dengan paragraph ID yang baru
                block.paragraphId = response.data.paragraph.id;
              }
              
              return response;
            } catch (error) {
              console.error('Error publishing paragraph:', error);
              throw error;
            }
          });

          // Wait for all paragraphs to be published
          await Promise.all(publishPromises);

          // LANGKAH 3: Hapus draft setelah berhasil publish
          await AutoSaveService.deleteDraftFromIndexedDB(article.value.id);
          
          // LANGKAH 4: Hapus autosave data dari backend jika ada
          try {
            await axios.delete(`/api/article/autosave/${articleId}`);
          } catch (error) {
            console.warn('Could not delete autosave data:', error);
          }

          // Update status
          autosaveStatus.value = 'idle';
          
          alert('Article published successfully!');
          
          return {
            message: "Article published!",
            article: {
              id: articleId,
              title: article.value.title,
              paragraphs: contentBlocks.value.map((block, index) => ({
                id: block.paragraphId,
                type: block.type,
                data: block.data,
                order: index
              }))
            }
          };
        } catch (error) {
          console.error('Error publishing article:', error);
          alert('Error publishing article: ' + error.message);
          throw error;
        }
      };

      // Watch untuk trigger autosave - hanya untuk title
      watch(() => article.value.title, () => {
        triggerAutosave();
      });

      // Watch contentBlocks untuk memastikan semua perubahan masuk ke IndexedDB
      watch(() => contentBlocks.value, async () => {
        // Simpan ke IndexedDB setiap kali ada perubahan pada contentBlocks
        try {
          await AutoSaveService.saveToIndexedDB(
            article.value.id,
            article.value.title,
            article.value.arcs_id,
            contentBlocks.value,
            coverPhotoUrl.value
          );
          console.log('ContentBlocks updated in IndexedDB');
        } catch (error) {
          console.error('Error updating contentBlocks in IndexedDB:', error);
        }
      }, { deep: true });

      // Watch route changes to update arc ID
      watch(() => route.params.arcId, (newArcId) => {
        if (newArcId) {
          const arcId = parseInt(newArcId);
          console.log('Route arcId changed to:', arcId);
          article.value.arcs_id = arcId;
          console.log('Article arcs_id updated to:', article.value.arcs_id);
        }
      }, { immediate: true });

      // Watch coverPhotoUrl agar selalu update jika sudah http
      watch(coverPhotoUrl, (val) => {
        if (val && val.startsWith('http')) {
          coverPhotoUrl.value = val;
        }
      });

      // Lifecycle hooks
      onMounted(async () => {
        await AutoSaveService.init();
        AutoSaveService.startBackgroundSync();
        
        // Set arc ID dari route params
        if (route.params.arcId) {
          const arcId = parseInt(route.params.arcId);
          article.value.arcs_id = arcId;
          console.log('Set arcs_id from route in onMounted:', arcId);
        }
        
        await loadDraft();
      });

      onUnmounted(() => {
        // Clear semua timer ketika komponen diunmount
        AutoSaveService.autosaveTimers.forEach((timer) => {
          clearTimeout(timer);
        });
      });

      return {
        article,
        contentBlocks,
        addBlock,
        addBlockAt,
        deleteBlock,
        saveArticle,
        showAddMenu,
        showInitialAddMenu,
        autosaveStatus,
        lastSaved,
        triggerAutosave,
        loadDraft,
        coverPhoto,
        coverPhotoUrl,
        coverPhotoInput,
        isUploadingCover,
        triggerCoverPhotoUpload,
        onCoverPhotoChange,
        removeCoverPhoto
      };
    }
  };
  </script>
  
  <style scoped>
  /* Cover Photo Banner Styles */
  .cover-banner {
    background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 50%, #e2e8f0 100%);
  }

  .cover-banner::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: radial-gradient(circle at 50% 50%, rgba(59, 130, 246, 0.05) 0%, transparent 70%);
    pointer-events: none;
  }

  /* Backdrop blur support fallback */
  @supports not (backdrop-filter: blur(4px)) {
    .backdrop-blur-sm {
      background-color: rgba(0, 0, 0, 0.7) !important;
    }
  }

  /* Smooth animations */
  .transition-all {
    transition-property: all;
    transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);
  }

  /* Block content styles */
  .block-content {
    min-height: 40px;
  }

  /* Custom scrollbar for content area */
  .container::-webkit-scrollbar {
    width: 6px;
  }

  .container::-webkit-scrollbar-track {
    background: transparent;
  }

  .container::-webkit-scrollbar-thumb {
    background: rgba(156, 163, 175, 0.3);
    border-radius: 3px;
  }

  .container::-webkit-scrollbar-thumb:hover {
    background: rgba(156, 163, 175, 0.5);
  }
  </style>
