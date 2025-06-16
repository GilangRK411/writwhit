// IndexedDB untuk autosave dengan delay 2 detik
import axios from '../../../../../axios';

class AutoSaveService {
  constructor() {
    this.dbName = 'MedriumAutosave';
    this.dbVersion = 1;
    this.storeName = 'drafts';
    this.db = null;
    this.autosaveDelay = 2000; // 2 detik
    this.autosaveTimers = new Map(); // Menyimpan timer untuk setiap artikel
  }

  // Inisialisasi IndexedDB
  async init() {
    if (this.db) return Promise.resolve();

    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.dbVersion);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        
        if (!db.objectStoreNames.contains(this.storeName)) {
          const store = db.createObjectStore(this.storeName, { keyPath: 'id' });
          store.createIndex('articleId', 'articleId', { unique: false });
          store.createIndex('timestamp', 'timestamp', { unique: false });
          store.createIndex('status', 'status', { unique: false });
        }
      };
    });
  }

  // Helper untuk mengkonversi data sebelum disimpan
  _prepareDataForStorage(data) {
    return JSON.parse(JSON.stringify(data));
  }

  // Helper untuk membuat transaksi
  _createTransaction(mode = 'readonly') {
    if (!this.db) throw new Error('Database not initialized');
    return this.db.transaction([this.storeName], mode);
  }

  // Helper untuk mengeksekusi request dalam transaksi
  _executeRequest(storeFn) {
    return new Promise((resolve, reject) => {
      try {
        const transaction = this._createTransaction('readwrite');
        const store = transaction.objectStore(this.storeName);

        transaction.onerror = () => reject(transaction.error);
        transaction.oncomplete = () => resolve();

        storeFn(store);
      } catch (error) {
        reject(error);
      }
    });
  }

  // Simpan ke IndexedDB dengan timestamp
  async saveToIndexedDB(articleId, title, contentBlocks, arcsId) {
    await this.init();

    const draftData = this._prepareDataForStorage({
      id: `draft_${articleId || 'new'}`,
      articleId: articleId,
      title: title,
      contentBlocks: contentBlocks,
      arcsId: arcsId,
      timestamp: Date.now(),
      status: 'pending'
    });

    return new Promise((resolve, reject) => {
      const transaction = this._createTransaction('readwrite');
      const store = transaction.objectStore(this.storeName);

      transaction.oncomplete = () => resolve(draftData);
      transaction.onerror = () => reject(transaction.error);

      store.put(draftData);
    });
  }

  // Ambil draft dari IndexedDB
  async getDraftFromIndexedDB(articleId = null) {
    await this.init();

    return new Promise((resolve, reject) => {
      const transaction = this._createTransaction('readonly');
      const store = transaction.objectStore(this.storeName);
      const request = store.get(`draft_${articleId || 'new'}`);

      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
    });
  }

  // Hapus draft dari IndexedDB
  async deleteDraftFromIndexedDB(articleId) {
    await this.init();

    return this._executeRequest(store => {
      store.delete(`draft_${articleId || 'new'}`);
    });
  }

  // Update status draft
  async updateDraftStatus(articleId, status) {
    await this.init();

    return new Promise(async (resolve, reject) => {
      try {
        const transaction = this._createTransaction('readwrite');
        const store = transaction.objectStore(this.storeName);

        transaction.onerror = () => reject(transaction.error);
        transaction.oncomplete = () => resolve();

        const draftKey = `draft_${articleId || 'new'}`;
        const getRequest = store.get(draftKey);

        getRequest.onsuccess = () => {
          const draft = getRequest.result;
          if (draft) {
            const updatedDraft = this._prepareDataForStorage({
              ...draft,
              status: status,
              lastSyncAttempt: Date.now()
            });
            store.put(updatedDraft);
          }
        };
      } catch (error) {
        reject(error);
      }
    });
  }

  // Gradual autosave - menyimpan ke IndexedDB dulu, lalu sync ke backend dengan delay
  scheduleAutosave(articleId, title, contentBlocks, arcsId, onSyncSuccess, onSyncError) {
    const draftKey = articleId || 'new';
    
    // Clear timer sebelumnya jika ada
    if (this.autosaveTimers.has(draftKey)) {
      clearTimeout(this.autosaveTimers.get(draftKey));
    }

    // Simpan ke IndexedDB langsung
    this.saveToIndexedDB(articleId, title, contentBlocks, arcsId)
      .catch(error => {
        console.error('Error saving to IndexedDB:', error);
        if (onSyncError) onSyncError(error);
      });

    // Set timer untuk sync ke backend setelah 2 detik
    const timer = setTimeout(async () => {
      try {
        await this.syncToBackend(draftKey, onSyncSuccess, onSyncError);
      } catch (error) {
        console.error('Autosave sync error:', error);
        if (onSyncError) onSyncError(error);
      }
    }, this.autosaveDelay);

    this.autosaveTimers.set(draftKey, timer);
  }

  // Sync ke backend dengan alur yang benar
  async syncToBackend(draftKey, onSyncSuccess, onSyncError) {
    let draft;
    try {
      draft = await this.getDraftFromIndexedDB(draftKey === 'new' ? null : draftKey);
      if (!draft) return;

      // Update status ke syncing
      await this.updateDraftStatus(draft.articleId, 'syncing');

      let response;
      
      if (!draft.articleId) {
        // FASE 1: Artikel belum ada - buat artikel dulu, lalu simpan paragraph drafts
        console.log('Creating new article and paragraph drafts');
        
        // Buat artikel baru dulu
        const articleResponse = await axios.post('/api/article', {
          title: draft.title,
          arcs_id: draft.arcsId,
        });

        const newArticleId = articleResponse.data.id;
        
        // Update draft dengan article ID baru
        draft.articleId = newArticleId;
        await this.saveToIndexedDB(newArticleId, draft.title, draft.contentBlocks, draft.arcsId);

        // Simpan setiap paragraf sebagai draft
        const saveParagraphPromises = draft.contentBlocks.map((block, index) => 
          axios.post('/api/paragraphs/drafts/new', {
            article_id: newArticleId,
            data: block.data,
            type: block.type,
            order: index,
            is_autosave: true,
            temp_id: block.id
          })
        );

        const paragraphResponses = await Promise.all(saveParagraphPromises);
        
        // Update block IDs dengan paragraph draft IDs
        const draftIds = [];
        paragraphResponses.forEach((res, index) => {
          if (res.data.draft) {
            draft.contentBlocks[index].draftId = res.data.draft.id;
            draftIds.push(res.data.draft.id);
          }
        });

        // Simpan mapping ke article_autosaves
        await axios.post('/api/article/autosave', {
          title: draft.title,
          article_id: newArticleId,
          content: JSON.stringify({
            paragraph_draft_ids: draftIds,
            arcs_id: draft.arcsId,
            block_order: draft.contentBlocks.map(block => ({
              temp_id: block.id,
              draft_id: block.draftId,
              type: block.type
            }))
          })
        });

        // Simpan kembali draft dengan draft IDs yang sudah diupdate
        await this.saveToIndexedDB(newArticleId, draft.title, draft.contentBlocks, draft.arcsId);

        response = articleResponse;
      } else {
        // FASE 2: Artikel sudah ada - update paragraph drafts dan mapping
        console.log('Updating existing paragraph drafts and mapping');
        
        const draftIds = [];
        
        // Simpan/update setiap paragraf ke paragraph_drafts
        const saveParagraphPromises = draft.contentBlocks.map((block, index) => {
          if (block.draftId) {
            // Jika sudah ada draft_id, update draft yang ada
            return axios.patch(`/api/paragraphs/drafts/${block.draftId}`, {
              data: block.data,
              type: block.type,
              order: index,
              is_autosave: true
            });
          } else if (block.paragraphId) {
            // Jika ada paragraph_id tapi belum ada draft_id, buat draft baru
            return axios.post(`/api/paragraphs/${block.paragraphId}/drafts`, {
              data: block.data,
              type: block.type,
              order: index,
              is_autosave: true
            });
          } else {
            // Jika paragraf benar-benar baru
            return axios.post('/api/paragraphs/drafts/new', {
              article_id: draft.articleId,
              data: block.data,
              type: block.type,
              order: index,
              is_autosave: true,
              temp_id: block.id
            });
          }
        });

        const paragraphResponses = await Promise.all(saveParagraphPromises);
        
        // Update block IDs dengan draft IDs
        paragraphResponses.forEach((res, index) => {
          if (res.data.draft && !draft.contentBlocks[index].draftId) {
            draft.contentBlocks[index].draftId = res.data.draft.id;
          }
          if (draft.contentBlocks[index].draftId) {
            draftIds.push(draft.contentBlocks[index].draftId);
          }
        });

        // Update mapping di article_autosaves
        await axios.post('/api/article/autosave', {
          title: draft.title,
          article_id: draft.articleId,
          content: JSON.stringify({
            paragraph_draft_ids: draftIds,
            arcs_id: draft.arcsId,
            block_order: draft.contentBlocks.map(block => ({
              temp_id: block.id,
              draft_id: block.draftId,
              paragraph_id: block.paragraphId,
              type: block.type
            }))
          })
        });

        // Simpan kembali draft dengan draft IDs yang sudah diupdate
        await this.saveToIndexedDB(draft.articleId, draft.title, draft.contentBlocks, draft.arcsId);

        response = paragraphResponses[0]; // Use first response for status check
      }

      if (response.status === 200 || response.status === 201) {
        // Update status ke synced
        await this.updateDraftStatus(draft.articleId, 'synced');
        if (onSyncSuccess) onSyncSuccess({
          ...draft,
          articleId: draft.articleId // Pastikan articleId dikembalikan
        });
      } else {
        throw new Error(`Sync failed: ${response.statusText}`);
      }

    } catch (error) {
      console.error('Sync error:', error);
      // Update status ke error
      if (draft) {
        await this.updateDraftStatus(draftKey === 'new' ? null : draftKey, 'error');
      }
      if (onSyncError) onSyncError(error);
      throw error;
    }
  }

  // Ambil semua draft yang belum tersync
  async getPendingDrafts() {
    await this.init();

    return new Promise((resolve, reject) => {
      const transaction = this._createTransaction('readonly');
      const store = transaction.objectStore(this.storeName);
      const index = store.index('status');
      const drafts = [];

      const request = index.openCursor(IDBKeyRange.bound('pending', 'error'));
      
      transaction.onerror = () => reject(transaction.error);
      
      request.onsuccess = (event) => {
        const cursor = event.target.result;
        if (cursor) {
          drafts.push(cursor.value);
          cursor.continue();
        } else {
          resolve(drafts);
        }
      };
    });
  }

  // Retry sync untuk draft yang gagal
  async retryFailedSyncs() {
    try {
      const pendingDrafts = await this.getPendingDrafts();
      
      for (const draft of pendingDrafts) {
        const timeSinceLastAttempt = Date.now() - (draft.lastSyncAttempt || draft.timestamp);
        
        // Retry jika sudah lebih dari 5 detik sejak percobaan terakhir
        if (timeSinceLastAttempt > 5000) {
          await this.syncToBackend(draft.articleId || 'new');
        }
      }
    } catch (error) {
      console.error('Error retrying failed syncs:', error);
    }
  }

  // Mulai background sync checker
  startBackgroundSync() {
    // Check setiap 30 detik untuk retry failed syncs
    setInterval(() => {
      this.retryFailedSyncs().catch(error => {
        console.error('Background sync error:', error);
      });
    }, 30000);
  }

  // Load draft dari backend berdasarkan article_autosaves mapping
  async loadDraftFromBackend(articleId = null) {
    try {
      // Get autosave mapping
      const autosaveResponse = await axios.get('/api/article/autosave');
      
      if (autosaveResponse.data && autosaveResponse.data.length > 0) {
        const autosave = articleId 
          ? autosaveResponse.data.find(draft => draft.article_id === articleId)
          : autosaveResponse.data[0]; // Get latest if no specific article_id
        
        if (autosave && autosave.content) {
          const contentData = JSON.parse(autosave.content);
          
          if (contentData.paragraph_draft_ids && contentData.paragraph_draft_ids.length > 0) {
            // Load actual paragraph drafts
            const draftPromises = contentData.paragraph_draft_ids.map(draftId =>
              axios.get(`/api/paragraphs/drafts/${draftId}`)
            );
            
            const draftResponses = await Promise.all(draftPromises);
            
            // Reconstruct content blocks from drafts
            const contentBlocks = contentData.block_order.map(blockInfo => {
              const draftResponse = draftResponses.find(res => 
                res.data.draft.id === blockInfo.draft_id
              );
              
              if (draftResponse) {
                return {
                  id: blockInfo.temp_id,
                  type: draftResponse.data.draft.type,
                  data: draftResponse.data.draft.data,
                  order: draftResponse.data.draft.order,
                  draftId: draftResponse.data.draft.id,
                  paragraphId: draftResponse.data.draft.paragraph_id
                };
              }
              return null;
            }).filter(block => block !== null);
            
            return {
              articleId: autosave.article_id,
              title: autosave.title,
              contentBlocks: contentBlocks,
              arcsId: contentData.arcs_id
            };
          }
        }
      }
      
      return null;
    } catch (error) {
      console.error('Error loading draft from backend:', error);
      return null;
    }
  }
}

export default new AutoSaveService(); 