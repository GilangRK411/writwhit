// IndexedDB untuk autosave dengan delay 2 detik - FIXED FLOW + OPTIMIZED SAVING
import axios from '../../../../../axios';

class AutoSaveService {
  constructor() {
    this.dbName = 'MedriumAutosave';
    this.dbVersion = 1;
    this.storeName = 'drafts';
    this.db = null;
    this.draftAutosaveDelay = 5000; // 5 seconds for draft autosave
    this.historyAutosaveDelay = 300000; // 5 minutes as minimum for history autosave, can be adjusted up to 30 minutes
    this.autosaveTimers = new Map(); // Menyimpan timer untuk setiap artikel (draft)
    this.historyTimers = new Map(); // Menyimpan timer untuk setiap artikel (history)
    this.articleCache = new Map(); // Cache untuk data artikel
    this.lastSyncedBlocks = new Map(); // Cache blok terakhir yang di-sync
    this.lastHistorySyncedBlocks = new Map(); // Cache blok terakhir yang di-sync ke history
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

  // Helper untuk deep clone dan sanitize objek sebelum disimpan ke IndexedDB
  _sanitizeForStorage(obj) {
    if (obj === null || typeof obj !== 'object') {
      return obj;
    }

    if (obj instanceof Date) {
      return new Date(obj.getTime());
    }

    if (Array.isArray(obj)) {
      return obj.map(item => this._sanitizeForStorage(item));
    }

    const cleanObj = {};
    for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        const value = obj[key];
        if (typeof value !== 'function' && !(value instanceof Error) && !(value instanceof Promise)) {
          try {
            const rawValue = value && value.hasOwnProperty('__v_raw') ? value.__v_raw : value;
            cleanObj[key] = this._sanitizeForStorage(rawValue);
          } catch (e) {
            console.warn(`Could not sanitize property ${key}:`, e);
            try {
              cleanObj[key] = JSON.parse(JSON.stringify(value));
            } catch (e2) {
              console.warn(`Could not JSON stringify property ${key}:`, e2);
            }
          }
        }
      }
    }
    return cleanObj;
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

  // Helper untuk membuat key yang konsisten
  _getDraftKey(articleId) {
    return `draft_${articleId || 'new'}`;
  }

  // Simpan ke IndexedDB dengan struktur baru
  async saveToIndexedDB(articleId, title, arcsId, contentBlocks) {
    await this.init();

    try {
      const sanitizedBlocks = this._sanitizeForStorage(contentBlocks);

      const blocks = {};
      const order = [];
      sanitizedBlocks.forEach((block, idx) => {
        blocks[idx] = {
          id: block.id,
          type: block.type,
          data: block.data,
          order: idx,
          draftId: block.draftId,
          paragraphId: block.paragraphId
        };
        order.push(idx);
      });

      const draftData = {
        id: this._getDraftKey(articleId),
        articleId: articleId,
        title: title,
        arcsId: arcsId,
        blocks: blocks,
        order: order,
        timestamp: Date.now(),
        status: 'pending'
      };

      return new Promise((resolve, reject) => {
        try {
          const transaction = this._createTransaction('readwrite');
          const store = transaction.objectStore(this.storeName);

          transaction.oncomplete = () => resolve(draftData);
          transaction.onerror = () => reject(transaction.error);

          store.put(draftData);
        } catch (error) {
          reject(error);
        }
      });
    } catch (error) {
      console.error('Error preparing data for IndexedDB:', error);
      throw error;
    }
  }

  // Ambil draft dari IndexedDB
  async getDraftFromIndexedDB(articleId = null) {
    await this.init();
    return new Promise((resolve, reject) => {
      const transaction = this._createTransaction('readonly');
      const store = transaction.objectStore(this.storeName);
      const request = store.get(this._getDraftKey(articleId));
      
      transaction.oncomplete = async () => {
        if (!request.result) return resolve(null);
        
        let { title, arcsId, articleId: artId, blocks, order, contentBlocks, timestamp, status } = request.result;
        
        // Migrasi struktur lama ke baru jika perlu
        if ((!blocks || !order) && Array.isArray(contentBlocks)) {
          blocks = {};
          order = [];
          contentBlocks.forEach((block, idx) => {
            blocks[idx] = { ...block };
            order.push(idx);
          });
          await this.saveToIndexedDB(artId, title, arcsId, contentBlocks);
        }
        
        const contentBlocksArr = order && blocks ? order.map(idx => blocks[idx]) : (contentBlocks || []);
        resolve({
          id: this._getDraftKey(artId),
          articleId: artId,
          title,
          arcsId,
          contentBlocks: contentBlocksArr,
          blocks,
          order,
          timestamp,
          status
        });
      };
      transaction.onerror = () => reject(transaction.error);
    });
  }

  // Hapus draft dari IndexedDB
  async deleteDraftFromIndexedDB(articleId) {
    await this.init();
    return this._executeRequest(store => {
      store.delete(this._getDraftKey(articleId));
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

        const draftKey = this._getDraftKey(articleId);
        const getRequest = store.get(draftKey);

        getRequest.onsuccess = () => {
          const draft = getRequest.result;
          if (draft) {
            const updatedDraft = this._sanitizeForStorage({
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

  // FIXED: Simplified autosave - hanya gunakan /api/article/autosave dan /api/paragraphs/drafts
  async _saveAutosaveOnly(articleId, title, arcsId, contentData) {
    try {
      // HANYA gunakan endpoint autosave - tidak menyentuh artikel utama
      const response = await axios.post('/api/article/autosave', {
        title,
        article_id: articleId,
        arcs_id: arcsId,
        content: JSON.stringify(contentData)
      });
      
      return response.data.article_id || articleId;
    } catch (error) {
      console.error('Error saving autosave:', error);
      throw error;
    }
  }

  // Bandingkan blok untuk menentukan apakah ada perubahan
  _hasBlockChanged(newBlock, oldBlock) {
    if (!oldBlock) return true; // Blok baru
    
    // Bandingkan properti utama
    if (newBlock.type !== oldBlock.type) return true;
    
    // Bandingkan data dengan deep comparison
    try {
      const newData = typeof newBlock.data === 'string' ? JSON.parse(newBlock.data) : newBlock.data;
      const oldData = typeof oldBlock.data === 'string' ? JSON.parse(oldBlock.data) : oldBlock.data;
      return JSON.stringify(newData) !== JSON.stringify(oldData);
    } catch (e) {
      console.warn('Error comparing block data:', e);
      return true; // Anggap berubah jika ada error
    }
  }

  // Dapatkan blok yang berubah saja
  _getChangedBlocks(currentBlocks, lastSyncedBlocks) {
    const changedBlocks = [];
    const lastSyncedMap = new Map();
    
    // Buat map dari blok terakhir yang di-sync
    if (lastSyncedBlocks) {
      lastSyncedBlocks.forEach(block => {
        lastSyncedMap.set(block.id, block);
      });
    }

    // Cek setiap blok current apakah berubah
    currentBlocks.forEach((block, index) => {
      const lastSyncedBlock = lastSyncedMap.get(block.id);
      
      if (this._hasBlockChanged(block, lastSyncedBlock)) {
        changedBlocks.push({
          ...block,
          order: index,
          isNew: !lastSyncedBlock
        });
      }
    });

    return changedBlocks;
  }

  // Gradual autosave for drafts - menyimpan ke IndexedDB dulu, lalu sync ke backend dengan delay hanya jika ada perubahan
  scheduleDraftAutosave(articleId, title, contentBlocks, arcsId, onSyncSuccess, onSyncError) {
    const draftKey = articleId || 'new';
    
    // Clear timer sebelumnya jika ada
    if (this.autosaveTimers.has(draftKey)) {
      clearTimeout(this.autosaveTimers.get(draftKey));
    }

    // Simpan ke IndexedDB langsung
    this.saveToIndexedDB(articleId, title, arcsId, contentBlocks)
      .catch(error => {
        console.error('Error saving to IndexedDB:', error);
        if (onSyncError) onSyncError(error);
      });

    // Set timer untuk sync ke backend setelah 5 detik, hanya jika ada perubahan
    const timer = setTimeout(async () => {
      try {
        const draft = await this.getDraftFromIndexedDB(draftKey === 'new' ? null : draftKey);
        if (!draft) return;

        const lastSyncedBlocks = this.lastSyncedBlocks.get(draftKey) || [];
        const currentBlocks = draft.order.map(idx => draft.blocks[idx]);
        const changedBlocks = this._getChangedBlocks(currentBlocks, lastSyncedBlocks);

        if (changedBlocks.length > 0) {
          await this.syncDraftToBackend(draftKey, onSyncSuccess, onSyncError);
        } else {
          console.log('No changes detected, skipping draft autosave sync.');
          if (onSyncSuccess) onSyncSuccess({ articleId: articleId });
        }
      } catch (error) {
        console.error('Draft autosave sync error:', error);
        if (onSyncError) onSyncError(error);
      }
    }, this.draftAutosaveDelay);

    this.autosaveTimers.set(draftKey, timer);
  }

  // Gradual autosave for history - menyimpan ke history endpoint dengan delay yang lebih panjang
  scheduleHistoryAutosave(articleId, contentBlocks, onSyncSuccess, onSyncError) {
    const draftKey = articleId || 'new';
    
    // Clear timer sebelumnya jika ada
    if (this.historyTimers.has(draftKey)) {
      clearTimeout(this.historyTimers.get(draftKey));
    }

    // Set timer untuk sync ke history endpoint setelah 5-30 menit, hanya jika ada perubahan
    const timer = setTimeout(async () => {
      try {
        const draft = await this.getDraftFromIndexedDB(draftKey === 'new' ? null : draftKey);
        if (!draft) return;

        const lastHistorySyncedBlocks = this.lastHistorySyncedBlocks.get(draftKey) || [];
        const currentBlocks = draft.order.map(idx => draft.blocks[idx]);
        const changedBlocks = this._getChangedBlocks(currentBlocks, lastHistorySyncedBlocks);

        if (changedBlocks.length > 0) {
          await this.syncHistoryToBackend(draftKey, onSyncSuccess, onSyncError);
        } else {
          console.log('No changes detected, skipping history autosave sync.');
          if (onSyncSuccess) onSyncSuccess({ articleId: articleId });
        }
      } catch (error) {
        console.error('History autosave sync error:', error);
        if (onSyncError) onSyncError(error);
      }
    }, this.historyAutosaveDelay);

    this.historyTimers.set(draftKey, timer);
  }

  // Sync draft to backend - menggunakan endpoint draft
  async syncDraftToBackend(draftKey, onSyncSuccess, onSyncError) {
    let draft;
    try {
      draft = await this.getDraftFromIndexedDB(draftKey === 'new' ? null : draftKey);
      if (!draft) return;

      const isBlocksEmpty = !draft.blocks || !Array.isArray(draft.order) || draft.order.length === 0;
      if ((!draft.title || draft.title.trim() === '') && isBlocksEmpty) {
        return;
      }

      await this.updateDraftStatus(draft.articleId, 'syncing');

      // Prepare content data untuk autosave
      const contentData = {
        paragraph_draft_ids: [],
        arcs_id: draft.arcsId,
        block_order: []
      };

      let finalArticleId = draft.articleId;

      if (!isBlocksEmpty) {
        // Dapatkan blok terakhir yang di-sync untuk perbandingan
        const lastSyncedBlocks = this.lastSyncedBlocks.get(draftKey) || [];
        const currentBlocks = draft.order.map(idx => draft.blocks[idx]);
        
        // Hanya ambil blok yang berubah
        const changedBlocks = this._getChangedBlocks(currentBlocks, lastSyncedBlocks);
        
        console.log(`Syncing ${changedBlocks.length} changed blocks out of ${currentBlocks.length} total blocks to draft`);

        // Selalu gunakan endpoint draft untuk semua paragraph drafts
        const saveParagraphPromises = changedBlocks.map(async (block) => {
          if (!block) return Promise.resolve();

          try {
            console.log(`Creating/updating draft for block ${block.id} using 'autosave' endpoint`);
            
            // Selalu gunakan endpoint autosave - backend akan handle duplicate berdasarkan temp_id
            const response = await axios.post('/api/paragraphs/drafts/autosave', {
              article_id: finalArticleId,
              type: block.type,
              data: block.data,
              order: block.order,
              is_current: true,
              is_autosave: true,
              temp_id: block.id // Ini yang akan mencegah duplicate
            });
            
            if (response.data && response.data.draft) {
              block.paragraphId = response.data.draft.paragraph_id;
              block.draftId = response.data.draft.id;
              
              // Update block di draft dengan draftId yang baru/updated
              draft.blocks[block.order].draftId = block.draftId;
              draft.blocks[block.order].paragraphId = block.paragraphId;
            } else {
              throw new Error('Gagal membuat/update draft paragraf: response tidak sesuai');
            }
            
            return response;
          } catch (error) {
            console.error('Error saving paragraph draft:', error);
            throw error;
          }
        });

        // Wait for all changed block operations to complete
        await Promise.all(saveParagraphPromises);

        // Collect all draft IDs (including unchanged ones)
        currentBlocks.forEach(block => {
          if (block.draftId) {
            contentData.paragraph_draft_ids.push(block.draftId);
            if (block.paragraphId) {
              contentData.block_order.push(block.paragraphId);
            }
          }
        });

        // Update cache dengan blok yang sudah di-sync
        this.lastSyncedBlocks.set(draftKey, [...currentBlocks]);
      }

      // Save hanya ke autosave endpoint - tidak menyentuh artikel utama
      finalArticleId = await this._saveAutosaveOnly(
        finalArticleId,
        draft.title,
        draft.arcsId,
        contentData
      );

      await this.updateDraftStatus(finalArticleId, 'synced');
      if (onSyncSuccess) onSyncSuccess({ articleId: finalArticleId });
      return finalArticleId;

    } catch (error) {
      console.error('Error syncing draft to backend:', error);
      await this.updateDraftStatus(draft?.articleId, 'error');
      if (onSyncError) onSyncError(error);
      throw error;
    }
  }

  // Sync history to backend - menggunakan endpoint history
  async syncHistoryToBackend(draftKey, onSyncSuccess, onSyncError) {
    let draft;
    try {
      draft = await this.getDraftFromIndexedDB(draftKey === 'new' ? null : draftKey);
      if (!draft) return;

      const isBlocksEmpty = !draft.blocks || !Array.isArray(draft.order) || draft.order.length === 0;
      if (isBlocksEmpty) {
        return;
      }

      await this.updateDraftStatus(draft.articleId, 'syncing_history');

      let finalArticleId = draft.articleId;

      if (!isBlocksEmpty) {
        // Dapatkan blok terakhir yang di-sync ke history untuk perbandingan
        const lastHistorySyncedBlocks = this.lastHistorySyncedBlocks.get(draftKey) || [];
        const currentBlocks = draft.order.map(idx => draft.blocks[idx]);
        
        // Hanya ambil blok yang berubah
        const changedBlocks = this._getChangedBlocks(currentBlocks, lastHistorySyncedBlocks);
        
        console.log(`Syncing ${changedBlocks.length} changed blocks out of ${currentBlocks.length} total blocks to history`);

        // Gunakan endpoint history untuk menyimpan versi
        const saveHistoryPromises = changedBlocks.map(async (block) => {
          if (!block) return Promise.resolve();

          try {
            console.log(`Saving history for block ${block.id} using 'versions' endpoint`);
            
            // Gunakan endpoint versions untuk menyimpan history
            const response = await axios.post(`/api/paragraphs/temp/${block.id}/versions`, {
              data: block.data,
              type: block.type,
              order: block.order,
              source: 'autosave'
            });
            
            if (response.data) {
              // Tidak perlu update draftId atau paragraphId, hanya history
              console.log(`History saved for block ${block.id}`);
            } else {
              throw new Error('Gagal menyimpan history paragraf: response tidak sesuai');
            }
            
            return response;
          } catch (error) {
            console.error('Error saving paragraph history:', error);
            throw error;
          }
        });

        // Wait for all changed block history operations to complete
        await Promise.all(saveHistoryPromises);

        // Update cache dengan blok yang sudah di-sync ke history
        this.lastHistorySyncedBlocks.set(draftKey, [...currentBlocks]);
      }

      await this.updateDraftStatus(finalArticleId, 'history_synced');
      if (onSyncSuccess) onSyncSuccess({ articleId: finalArticleId });
      return finalArticleId;

    } catch (error) {
      console.error('Error syncing history to backend:', error);
      await this.updateDraftStatus(draft?.articleId, 'history_error');
      if (onSyncError) onSyncError(error);
      throw error;
    }
  }

  // Load draft dari backend (untuk initial load)
  async loadDraftFromBackend(articleId) {
    if (!articleId) return null;
    
    try {
      const response = await axios.get(`/api/article/autosave/${articleId}`);
      if (response.data && response.data.autosave) {
        const autosave = response.data.autosave;
        const content = JSON.parse(autosave.content || '{}');
        
        // Load paragraph drafts
        const contentBlocks = [];
        if (content.paragraph_draft_ids && content.paragraph_draft_ids.length > 0) {
          for (const draftId of content.paragraph_draft_ids) {
            try {
              const draftResponse = await axios.get(`/api/paragraphs/drafts/${draftId}`);
              if (draftResponse.data && draftResponse.data.draft) {
                const draft = draftResponse.data.draft;
                contentBlocks.push({
                  id: draft.temp_id || `block_${draft.id}`,
                  type: draft.type,
                  data: draft.data,
                  draftId: draft.id,
                  paragraphId: draft.paragraph_id,
                  order: draft.order
                });
              }
            } catch (error) {
              console.error('Error loading paragraph draft:', error);
            }
          }
        }
        
        // Sort by order
        contentBlocks.sort((a, b) => a.order - b.order);
        
        // Set initial cache untuk perbandingan selanjutnya
        const draftKey = articleId || 'new';
        this.lastSyncedBlocks.set(draftKey, [...contentBlocks]);
        
        return {
          articleId: articleId,
          title: autosave.title,
          arcsId: content.arcs_id,
          contentBlocks: contentBlocks
        };
      }
    } catch (error) {
      console.error('Error loading draft from backend:', error);
    }
    
    return null;
  }

  // Update isBlockEqual to properly compare blocks
  isBlockEqual(a, b) {
    if (!a || !b) return false;
    if (a.type !== b.type) return false;
    
    try {
      const aData = typeof a.data === 'string' ? JSON.parse(a.data) : a.data;
      const bData = typeof b.data === 'string' ? JSON.parse(b.data) : b.data;
      return JSON.stringify(aData) === JSON.stringify(bData);
    } catch (e) {
      console.warn('Error comparing block data:', e);
      return false;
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
    setInterval(() => {
      this.retryFailedSyncs().catch(error => {
        console.error('Background sync error:', error);
      });
    }, 30000);
  }

  // Clear cache untuk artikel tertentu (berguna saat load fresh)
  clearSyncCache(articleId) {
    const draftKey = articleId || 'new';
    this.lastSyncedBlocks.delete(draftKey);
  }
}

export default new AutoSaveService();
