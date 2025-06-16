<template>
    <div class="min-h-screen bg-white text-gray-900">
      <!-- Header -->
      <header class="border-b border-gray-200 py-4">
        <div class="container mx-auto px-4 flex justify-between items-center">
          <div class="flex items-center space-x-4">
            <h1 class="text-xl font-bold">Modern Editor</h1>
            
            <!-- Autosave Status Indicator -->
            <div class="flex items-center text-sm">
              <div class="flex items-center space-x-2">
                <div v-if="autosaveStatus === 'saving'" class="flex items-center text-blue-600">
                  <svg class="animate-spin h-4 w-4 mr-1" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Menyimpan...
                </div>
                
                <div v-else-if="autosaveStatus === 'saved'" class="flex items-center text-green-600">
                  <svg class="h-4 w-4 mr-1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                    <path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd" />
                  </svg>
                  Tersimpan {{ lastSaved }}
                </div>
                
                <div v-else-if="autosaveStatus === 'error'" class="flex items-center text-red-600">
                  <svg class="h-4 w-4 mr-1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                    <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
                  </svg>
                  Error menyimpan
                </div>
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
                @delete="deleteBlock(index)"
              />
              <ImageBlock 
                v-else-if="block.type === 'image'"
                v-model="block.data"
                @delete="deleteBlock(index)"
              />
              <AudioBlock 
                v-else-if="block.type === 'audio'"
                v-model="block.data"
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
  import { useRoute } from 'vue-router';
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
      const showAddMenu = ref(false);
      const showInitialAddMenu = ref(false);
      const autosaveStatus = ref('idle'); // idle, saving, saved, error
      const lastSaved = ref(null);

      // Get arcs_id from route parameter
      const getArcsIdFromRoute = () => {
        // URL format: /create-a/:arcId/chapter/:chapterId
        // Use route.params instead of parsing path manually
        if (route.params.arcId) {
          const arcId = parseInt(route.params.arcId);
          return arcId;
        }
        return null;
      };

      const article = ref({
        id: null, // Article ID akan diset setelah artikel dibuat atau dimuat dari draft
        title: '',
        arcs_id: 1 // Will be updated by route watcher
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
      const deleteBlock = (index) => {
        contentBlocks.value.splice(index, 1);
        
        // Update order for remaining blocks
        contentBlocks.value.forEach((block, i) => {
          block.order = i;
        });
      };
  
      // Trigger autosave ketika ada perubahan
      const triggerAutosave = () => {
        if (article.value.title || contentBlocks.value.length > 0) {
          autosaveStatus.value = 'saving';
          
          console.log('Triggering autosave with arcs_id:', article.value.arcs_id);
          
          AutoSaveService.scheduleAutosave(
            article.value.id || null, // article ID (null untuk artikel baru)
            article.value.title,
            contentBlocks.value,
            article.value.arcs_id,
            // Success callback
            (draft) => {
              autosaveStatus.value = 'saved';
              lastSaved.value = new Date().toLocaleTimeString();
              
              // Update article ID jika baru dibuat
              if (!article.value.id && draft.articleId) {
                article.value.id = draft.articleId;
              }

              // Update contentBlocks dengan paragraph IDs jika ada
              if (draft.contentBlocks) {
                draft.contentBlocks.forEach((draftBlock, index) => {
                  if (draftBlock.paragraphId && contentBlocks.value[index]) {
                    contentBlocks.value[index].paragraphId = draftBlock.paragraphId;
                  }
                });
              }
            },
            // Error callback
            (error) => {
              autosaveStatus.value = 'error';
              console.error('Autosave error:', error);
            }
          );
        }
      };

      // Validate arc ID (simplified - just log for now)
      const validateArcId = async () => {
        console.log('Current route path:', route.path);
        console.log('Route params:', route.params);
        console.log('Route params arcId:', route.params.arcId);
        console.log('Article arcs_id:', article.value.arcs_id);
        if (article.value.arcs_id && article.value.arcs_id !== 1) {
          console.log('Using arc ID from route:', article.value.arcs_id);
        }
      };

      // Load draft ketika komponen dimount
      const loadDraft = async () => {
        try {
          // Coba load dari IndexedDB dulu
          const localDraft = await AutoSaveService.getDraftFromIndexedDB();
          if (localDraft) {
            article.value.id = localDraft.articleId || null;
            article.value.title = localDraft.title || '';
            // Don't override arcs_id from draft if we have route params
            if (!route.params.arcId) {
              article.value.arcs_id = localDraft.arcsId || 1;
            }
            contentBlocks.value = localDraft.contentBlocks || [];
            return;
          }

          // Jika tidak ada draft lokal, coba load dari backend
          const backendDraft = await AutoSaveService.loadDraftFromBackend();
          if (backendDraft) {
            article.value.id = backendDraft.articleId || null;
            article.value.title = backendDraft.title || '';
            // Don't override arcs_id from draft if we have route params
            if (!route.params.arcId) {
              article.value.arcs_id = backendDraft.arcsId || 1;
            }
            contentBlocks.value = backendDraft.contentBlocks || [];
            
            // Simpan ke IndexedDB untuk cache
            await AutoSaveService.saveToIndexedDB(
              backendDraft.articleId,
              backendDraft.title,
              backendDraft.contentBlocks,
              backendDraft.arcsId
            );
          }
        } catch (error) {
          console.error('Error loading draft:', error);
        }
      };

      // Save article to API (Publish)
      const saveArticle = async () => {
        try {
          console.log('Saving article with arcs_id:', article.value.arcs_id);
          console.log('Full article object:', article.value);
          
          // First save the article metadata
          const payload = {
            title: article.value.title,
            arcs_id: article.value.arcs_id,
          };
          console.log('API payload:', payload);
          
          const articleResponse = await axios.post('/api/article', payload);

          const articleId = articleResponse.data.id;

          // Prepare paragraphs data - hanya yang belum punya paragraphId
          const newParagraphsData = contentBlocks.value
            .filter(block => !block.paragraphId)
            .map((block, index) => ({
              article_id: articleId,
              type: block.type,
              data: block.data,
              order: contentBlocks.value.indexOf(block)
            }));

          let paragraphsResponse = null;
          if (newParagraphsData.length > 0) {
            // Save new paragraphs in bulk
            paragraphsResponse = await axios.post('/api/paragraphs/bulk', {
              paragraphs: newParagraphsData
            });

            // Update contentBlocks dengan paragraph IDs yang baru
            let newIdIndex = 0;
            contentBlocks.value.forEach((block, index) => {
              if (!block.paragraphId) {
                block.paragraphId = paragraphsResponse.data.ids[newIdIndex];
                newIdIndex++;
              }
            });
          }

          // Update existing paragraphs yang sudah ada paragraphId
          const updatePromises = contentBlocks.value
            .filter(block => block.paragraphId)
            .map(block => 
              axios.patch(`/api/paragraphs/${block.paragraphId}`, {
                data: block.data
              })
            );

          if (updatePromises.length > 0) {
            await Promise.all(updatePromises);
          }

          // Hapus draft setelah berhasil publish
          await AutoSaveService.deleteDraftFromIndexedDB(article.value.id);
          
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
          console.error('Error saving article:', error);
          throw error;
        }
      };
  
      // Watch untuk trigger autosave
      watch(() => article.value.title, () => {
        triggerAutosave();
      });

      watch(() => contentBlocks.value, () => {
        triggerAutosave();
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
        
        // Ensure route params are processed first
        if (route.params.arcId) {
          const arcId = parseInt(route.params.arcId);
          article.value.arcs_id = arcId;
          console.log('Set arcs_id from route in onMounted:', arcId);
        }
        
        await validateArcId();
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