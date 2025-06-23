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
              <AudioBlock 
                v-else-if="block.type === 'audio'"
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
              <button
                @click="addBlockAt(index + 1, 'audio'); showAddMenu = false"
                class="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
              >
                Audio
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
              <button
                @click="addBlock('audio'); showInitialAddMenu = false"
                class="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
              >
                Audio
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
  import AudioBlock from './extension/write-audio-block.vue';
  import AutoSaveService from './extension/write-autosave.js';
  import axios from '../../../../axios';

  export default {
    components: {
      ParagraphEditor,
      ImageBlock,
      AudioBlock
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

      // Generate unique ID for blocks
      const generateId = () => Math.random().toString(36).substr(2, 9);

      // Add a new block at the end
      const addBlock = (type = 'paragraph') => {
        contentBlocks.value.push({
          id: generateId(),
          type,
          data: type === 'paragraph' ? { text: '' } : { url: '', caption: '' },
          order: contentBlocks.value.length
        });
      };

      // Add a new block at specific position
      const addBlockAt = (index, type = 'paragraph') => {
        contentBlocks.value.splice(index, 0, {
          id: generateId(),
          type,
          data: type === 'paragraph' ? { text: '' } : { url: '', caption: '' },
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
            contentBlocks.value
          );
          
          console.log(`Block deleted and IndexedDB updated`);
        } catch (error) {
          console.error('Error deleting block:', error);
          alert('Failed to delete block: ' + error.message);
        }
      };

      // Trigger autosave ketika ada perubahan (hanya untuk title dan global changes)
      const triggerAutosave = () => {
        // Autosave untuk title dan semua content blocks (untuk IndexedDB)
        if (article.value.title) {
          autosaveStatus.value = 'saving';
          
          console.log('Triggering title autosave with arcs_id:', article.value.arcs_id);
          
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
              console.error('Title autosave error:', error);
            }
          );
        }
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
            return;
          }

          // Jika tidak ada draft lokal, coba load dari backend
          const backendDraft = await AutoSaveService.loadDraftFromBackend(articleId);
          if (backendDraft) {
            article.value.id = backendDraft.articleId || null;
            article.value.title = backendDraft.title || '';
            if (!route.params.arcId) {
              article.value.arcs_id = backendDraft.arcsId || 1;
            }
            contentBlocks.value = backendDraft.contentBlocks || [];
            
            // Simpan ke IndexedDB untuk cache
            await AutoSaveService.saveToIndexedDB(
              backendDraft.articleId,
              backendDraft.title,
              backendDraft.arcsId,
              backendDraft.contentBlocks
            );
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
          const payload = {
            title: article.value.title,
            arcs_id: article.value.arcs_id,
          };
          
          let articleResponse;
          if (article.value.id) {
            // Update artikel yang sudah ada
            articleResponse = await axios.put(`/api/article/${article.value.id}`, payload);
          } else {
            // Buat artikel baru
            articleResponse = await axios.post('/api/article', payload);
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

      // PERBAIKAN: Watch contentBlocks untuk memastikan semua perubahan masuk ke IndexedDB
      watch(() => contentBlocks.value, async () => {
        // Simpan ke IndexedDB setiap kali ada perubahan pada contentBlocks
        try {
          await AutoSaveService.saveToIndexedDB(
            article.value.id,
            article.value.title,
            article.value.arcs_id,
            contentBlocks.value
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
        loadDraft
      };
    }
  };
  </script>
  
  <style>
  /* Add any additional styles here */
  .block-content {
    min-height: 40px;
  }
  </style>
