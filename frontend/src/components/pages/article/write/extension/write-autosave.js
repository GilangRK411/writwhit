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

  // Helper untuk memvalidasi data gambar sebelum disimpan
  _validateImageData(data) {
    if (!data) return {};
    
    const validatedData = {
      url: data.url || '',
      caption: data.caption || ''
    };
    
    // Jangan simpan file object di IndexedDB, tetapi pertahankan URL jika ada
    if (data.file) {
      console.log('File object detected, excluding from IndexedDB storage');
    }
    
    // Pastikan URL tidak dihapus jika sudah ada
    if (data.url && data.url.startsWith('http')) {
      console.log('Preserving existing image URL:', data.url);
      validatedData.url = data.url;
    }
    
    return validatedData;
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
  async saveToIndexedDB(articleId, title, arcsId, contentBlocks, coverPhotoUrl = null) {
    await this.init();

    try {
      const sanitizedBlocks = contentBlocks.map(block => {
        // Jangan hapus property file pada blok image
        if (block.type === 'image' && block.data && block.data.file) {
          return { ...block };
        }
        // Untuk blok lain, tetap gunakan _sanitizeForStorage
        return this._sanitizeForStorage(block);
      });

      const blocks = {};
      const order = [];
      sanitizedBlocks.forEach((block, idx) => {
        // PERBAIKAN: Pastikan image data ter-sanitize dengan benar
        let blockData = block.data;
        if (block.type === 'image' && blockData) {
          blockData = this._validateImageData(blockData);
          // Jangan simpan File object di IndexedDB
          if (blockData.file) {
            delete blockData.file;
          }
        }
        
        blocks[idx] = {
          id: block.id,
          type: block.type,
          data: blockData,
          order: idx,
          draftId: block.draftId,
          paragraphId: block.paragraphId
        };
        order.push(idx);
      });

      // Jika coverPhotoUrl berupa blob: url, biarkan, nanti akan diupdate setelah autosave sukses
      // Jika sudah berupa http, simpan langsung
      let finalCoverPhotoUrl = coverPhotoUrl;
      if (coverPhotoUrl && coverPhotoUrl.startsWith('blob:')) {
        // Nanti akan diupdate setelah autosave sukses
      } else if (coverPhotoUrl && coverPhotoUrl.startsWith('http')) {
        finalCoverPhotoUrl = coverPhotoUrl;
      }

      const draftData = {
        id: this._getDraftKey(articleId),
        articleId: articleId,
        title: title,
        arcsId: arcsId,
        blocks: blocks,
        order: order,
        coverPhotoUrl: finalCoverPhotoUrl,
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
        
        let { title, arcsId, articleId: artId, blocks, order, contentBlocks, coverPhotoUrl, timestamp, status } = request.result;
        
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
          coverPhotoUrl,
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

  async _saveAutosaveOnly(articleId, title, arcsId, contentData, coverPhoto = null) {
    try {
      // HANYA gunakan endpoint autosave - tidak menyentuh artikel utama
      if (coverPhoto && (coverPhoto instanceof File || coverPhoto instanceof Blob)) {
        // Jika ada cover photo, gunakan FormData
        const formData = new FormData();
        formData.append('title', title);
        formData.append('article_id', articleId || '');
        formData.append('arcs_id', arcsId);
        formData.append('content', JSON.stringify(contentData));
        formData.append('cover_photo', coverPhoto);
        
        const response = await axios.post('/api/article/autosave', formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        
        return response.data.article_id || articleId;
      } else {
        // Jika tidak ada cover photo, gunakan JSON biasa
        const response = await axios.post('/api/article/autosave', {
          title,
          article_id: articleId,
          arcs_id: arcsId,
          content: JSON.stringify(contentData)
        });
        
        return response.data.article_id || articleId;
      }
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
  scheduleDraftAutosave(articleId, title, contentBlocks, arcsId, onSyncSuccess, onSyncError, coverPhoto = null) {
    const draftKey = articleId || 'new';
    
    // LOG: Cek apakah property file ada di contentBlocks yang diterima
    contentBlocks.forEach((block, index) => {
      if (block.type === 'image') {
        console.log(`scheduleDraftAutosave: block ${index} (${block.id}) has file?`, !!block.data.file, block.data);
      }
    });
    
    // Clear timer sebelumnya jika ada
    if (this.autosaveTimers.has(draftKey)) {
      clearTimeout(this.autosaveTimers.get(draftKey));
    }

    // Simpan ke IndexedDB langsung dengan coverPhotoUrl  
    const coverPhotoUrlForSave = coverPhoto ? URL.createObjectURL(coverPhoto) : null;
    this.saveToIndexedDB(articleId, title, arcsId, contentBlocks, coverPhotoUrlForSave)
      .catch(error => {
        console.error('Error saving to IndexedDB:', error);
        if (onSyncError) onSyncError(error);
      });

    // Set timer untuk sync ke backend setelah 5 detik, hanya jika ada perubahan
    const timer = setTimeout(async () => {
      try {
        const lastSyncedBlocks = this.lastSyncedBlocks.get(draftKey) || [];
        const changedBlocks = this._getChangedBlocks(contentBlocks, lastSyncedBlocks);
        const lastSyncedDraft = this.articleCache.get(draftKey);

        // PERBAIKAN: Selalu sync jika title berubah, belum pernah sync, atau ada perubahan cover photo
        const titleChanged = !lastSyncedDraft || lastSyncedDraft.title !== title;
        const arcsIdChanged = !lastSyncedDraft || lastSyncedDraft.arcsId !== arcsId;
        const hasContentChanges = changedBlocks.length > 0;
        // Check for cover photo changes (if coverPhoto is provided or was previously set)
        const hasCoverPhotoChange = coverPhoto !== undefined || (lastSyncedDraft && lastSyncedDraft.coverPhoto !== undefined);
        
        if (hasContentChanges || titleChanged || arcsIdChanged || hasCoverPhotoChange) {
          console.log('Changes detected:', { titleChanged, arcsIdChanged, hasContentChanges, hasCoverPhotoChange });
          await this.syncDraftToBackend(draftKey, { title, arcsId, contentBlocks, coverPhoto }, onSyncSuccess, onSyncError);
        } else {
          console.log('No changes detected in content, title, arcs_id, or cover photo, skipping draft autosave sync.');
          if (onSyncSuccess) onSyncSuccess({ articleId: articleId });
        }
      } catch (error) {
        console.error('Draft autosave sync error:', error);
        if (onSyncError) onSyncError(error);
      }
    }, this.draftAutosaveDelay);

    this.autosaveTimers.set(draftKey, timer);
  }

  // Autosave untuk blok individual
  scheduleBlockAutosave(articleId, blockId, blockData, blockType, blockOrder, arcsId, onSyncSuccess, onSyncError) {
    const blockKey = `${articleId || 'new'}_${blockId}`;
    
    // Clear timer sebelumnya untuk blok ini
    if (this.autosaveTimers.has(blockKey)) {
      clearTimeout(this.autosaveTimers.get(blockKey));
    }

    // Set timer untuk sync blok individual ke backend
    const timer = setTimeout(async () => {
      try {
        console.log(`Auto-saving individual block ${blockId}`);
        await this.syncBlockToBackend(articleId, blockId, blockData, blockType, blockOrder, onSyncSuccess, onSyncError);
      } catch (error) {
        console.error('Block autosave sync error:', error);
        if (onSyncError) onSyncError(error);
      }
    }, this.draftAutosaveDelay);

    this.autosaveTimers.set(blockKey, timer);
  }

  // Sync blok individual ke backend
  async syncBlockToBackend(articleId, blockId, blockData, blockType, blockOrder, onSyncSuccess, onSyncError) {
    try {
      console.log(`Syncing individual block ${blockId} to backend`);
      
      let response;
      if (blockType === 'image' && blockData) {
        console.log('AutoSaveService: block.data sebelum FormData (individual)', blockData);
        const formData = new FormData();
        formData.append('article_id', articleId || '');
        formData.append('type', blockType);
        formData.append('order', blockOrder.toString());
        formData.append('is_current', 'true');
        formData.append('is_autosave', 'true');
        formData.append('temp_id', blockId);
        
        if (blockData.file && (blockData.file instanceof File || blockData.file instanceof Blob)) {
          formData.append('file', blockData.file);
          formData.append('data[file]', blockData.file);
          console.log(`Sending file/blob for individual image block ${blockId}`);
        } else if (blockData.url) {
          console.log(`Using existing URL for individual image block ${blockId}`);
        } else {
          console.warn(`Individual image block ${blockId} has no file/blob or URL to send`);
          return;
        }
        
        const imageData = {
          caption: blockData.caption || '',
          url: blockData.url ? blockData.url.replace('https://medriumstorage.blob.core.windows.net/article-photos/', '').replace('https://medriumstorage.blob.core.windows.net/', '').replace('/article-photos/', '') : ''
        };
        Object.entries(imageData).forEach(([key, value]) => {
          formData.append(`data[${key}]`, value);
        });
        
        if (blockData.caption) {
          formData.append('caption', blockData.caption);
        }
        
        response = await axios.post('/api/paragraphs/drafts/autosave', formData, {
          headers: {
            'Content-Type': 'multipart/form-data'
          }
        });
      } else {
        console.log(`Sending individual data for block ${blockId} of type ${blockType}:`, blockData);
        
        response = await axios.post('/api/paragraphs/drafts/autosave', {
          article_id: articleId || '',
          type: blockType,
          data: blockData || {},
          order: blockOrder,
          is_current: true,
          is_autosave: true,
          temp_id: blockId
        });
      }
      
      if (response.data && response.data.draft) {
        console.log(`Individual block ${blockId} saved successfully`);
        
        // Handle URL from backend response for image blocks
        let responseData = response.data.draft.data;
        if (blockType === 'image' && responseData && responseData.url) {
          let newUrl = responseData.url;
          // Jika URL tidak lengkap (hanya path), tambahkan base URL Azure Storage
          if (!newUrl.startsWith('http')) {
            newUrl = 'https://medriumstorage.blob.core.windows.net/article-photos/' + newUrl;
          }
          responseData = { ...responseData, url: newUrl };
          console.log(`Updated individual block image URL: ${newUrl}`);
        }
        
        if (onSyncSuccess) onSyncSuccess({ 
          blockId: blockId,
          draftId: response.data.draft.id,
          paragraphId: response.data.draft.paragraph_id,
          data: responseData
        });
      }
      
    } catch (error) {
      console.error('Error syncing individual block to backend:', error);
      if (onSyncError) onSyncError(error);
      throw error;
    }
  }

  // Hapus draft blok
  async deleteBlockDraft(tempId) {
    try {
      console.log(`Deleting draft with temp_id ${tempId}`);
      const response = await axios.delete(`/api/paragraphs/drafts/${tempId}`);
      console.log(`Draft with temp_id ${tempId} deleted successfully`);
      return response.data;
    } catch (error) {
      console.error('Error deleting draft:', error);
      throw error;
    }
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

// Perbaikan di bagian syncDraftToBackend untuk image blocks
  async syncDraftToBackend(draftKey, draftData, onSyncSuccess, onSyncError) {
    try {
      // Gunakan data asli dari parameter, bukan dari IndexedDB
      const { title, arcsId, contentBlocks, coverPhoto } = draftData;
      const articleId = draftKey === 'new' ? null : draftKey;

      const isBlocksEmpty = !contentBlocks || contentBlocks.length === 0;
      if ((!title || title.trim() === '') && isBlocksEmpty) {
        return;
      }

      this.articleCache.set(draftKey, { title, arcsId });
      await this.updateDraftStatus(articleId, 'syncing');

      const contentData = {
        paragraph_draft_ids: [],
        arcs_id: arcsId,
        block_order: []
      };

      let finalArticleId = articleId;

      if (!isBlocksEmpty) {
        const lastSyncedBlocks = this.lastSyncedBlocks.get(draftKey) || [];
        const changedBlocks = this._getChangedBlocks(contentBlocks, lastSyncedBlocks);
        
        console.log(`Syncing ${changedBlocks.length} changed blocks out of ${contentBlocks.length} total blocks to draft`);

        const saveParagraphPromises = changedBlocks.map(async (block) => {
          if (!block) return Promise.resolve();

          try {
            console.log(`Creating/updating draft for block ${block.id} using 'autosave' endpoint`);
            
            let response;
            if (block.type === 'image' && block.data) {
              console.log('AutoSaveService: block.data sebelum FormData', block.data);
              const formData = new FormData();
              formData.append('article_id', finalArticleId || '');
              formData.append('type', block.type);
              formData.append('order', block.order.toString());
              formData.append('is_current', 'true');
              formData.append('is_autosave', 'true');
              formData.append('temp_id', block.id);
              
              // PERBAIKAN: Prioritaskan file/blob, tetapi tetap kirim URL jika ada
              if (block.data.file && (block.data.file instanceof File || block.data.file instanceof Blob)) {
                formData.append('file', block.data.file);
                // Tambahkan juga ke data[file] agar backend bisa mendeteksi
                formData.append('data[file]', block.data.file);
                console.log(`Sending file/blob for image block ${block.id}`);
              } else if (block.data.url) {
                // Jika sudah ada URL, gunakan sebagai referensi (gambar sudah diupload sebelumnya)
                console.log(`Using existing URL for image block ${block.id}`);
              } else {
                // Jika tidak ada file dan tidak ada URL, skip atau beri peringatan
                console.warn(`Image block ${block.id} has no file/blob or URL to send`);
                return Promise.resolve(); // Skip block ini
              }
              
              // Kirim metadata gambar termasuk URL jika ada, tetapi hanya path-nya tanpa prefix tambahan
              const imageData = {
                caption: block.data.caption || '',
                url: block.data.url ? block.data.url.replace('https://medriumstorage.blob.core.windows.net/article-photos/', '').replace('https://medriumstorage.blob.core.windows.net/', '').replace('/article-photos/', '') : ''
              };
              // Kirim data sebagai array, bukan string
              Object.entries(imageData).forEach(([key, value]) => {
                formData.append(`data[${key}]`, value);
              });
              
              if (block.data.caption) {
                formData.append('caption', block.data.caption);
              }
              
              response = await axios.post('/api/paragraphs/drafts/autosave', formData, {
                headers: {
                  'Content-Type': 'multipart/form-data'
                }
              });
            } else {
              // Untuk tipe lain, gunakan format JSON biasa
              console.log(`Sending data for block ${block.id} of type ${block.type}:`, block.data);
              
              const blockData = block.data || {};
              
              response = await axios.post('/api/paragraphs/drafts/autosave', {
                article_id: finalArticleId || '',
                type: block.type,
                data: blockData,
                order: block.order,
                is_current: true,
                is_autosave: true,
                temp_id: block.id
              });
            }
            
            if (response.data && response.data.draft) {
              block.paragraphId = response.data.draft.paragraph_id;
              block.draftId = response.data.draft.id;
              
              // Update URL with the backend response (Azure Storage)
              if (block.type === 'image' && response.data.draft.data && response.data.draft.data.url) {
                let newUrl = response.data.draft.data.url;
                // Jika URL tidak lengkap (hanya path), tambahkan base URL Azure Storage
                if (!newUrl.startsWith('http')) {
                  newUrl = 'https://medriumstorage.blob.core.windows.net/article-photos/' + newUrl;
                }
                block.data.url = newUrl;
                // Hapus file object setelah berhasil diupload untuk menghemat memory
                if (block.data.file) {
                  delete block.data.file;
                }
              }
            } else {
              throw new Error('Gagal membuat/update draft paragraf: response tidak sesuai');
            }
            
            return response;
          } catch (error) {
            console.error('Error saving paragraph draft:', error);
            if (error.response) {
              console.error('Response error:', error.response.data);
            }
            throw error;
          }
        });

        await Promise.all(saveParagraphPromises);

        this.lastSyncedBlocks.set(draftKey, [...contentBlocks]);
      }

      // Collect all draft IDs from all blocks to ensure paragraph_draft_ids is populated
      contentBlocks.forEach(block => {
        if (block.draftId) {
          contentData.paragraph_draft_ids.push(block.draftId);
          if (block.paragraphId) {
            contentData.block_order.push(block.paragraphId);
          }
        } else if (block.id) {
          // If draftId is not available but a temp_id or block id exists, use it as a fallback
          contentData.paragraph_draft_ids.push(block.id);
          if (block.paragraphId) {
            contentData.block_order.push(block.paragraphId);
          }
        }
      });

      // Simpan autosave dan dapatkan response (mungkin ada cover_photo_url)
      let autosaveResponse;
      try {
        autosaveResponse = await axios.post('/api/article/autosave', (() => {
          if (coverPhoto && (coverPhoto instanceof File || coverPhoto instanceof Blob)) {
            const formData = new FormData();
            formData.append('title', title);
            formData.append('article_id', finalArticleId || '');
            formData.append('arcs_id', arcsId);
            formData.append('content', JSON.stringify(contentData));
            formData.append('cover_photo', coverPhoto);
            return formData;
          } else {
            return {
              title,
              article_id: finalArticleId,
              arcs_id: arcsId,
              content: JSON.stringify(contentData),
            };
          }
        })(), coverPhoto && (coverPhoto instanceof File || coverPhoto instanceof Blob)
          ? { headers: { 'Content-Type': 'multipart/form-data' } }
          : undefined);
      } catch (error) {
        await this.updateDraftStatus(finalArticleId, 'error');
        if (onSyncError) onSyncError(error);
        throw error;
      }
      if (autosaveResponse && autosaveResponse.data) {
        finalArticleId = autosaveResponse.data.draft?.article_id || finalArticleId;
        // Update coverPhotoUrl jika ada dari backend
        if (autosaveResponse.data.draft && autosaveResponse.data.draft.cover_photo) {
          let coverPhotoUrl = autosaveResponse.data.draft.cover_photo;
          // Jika URL tidak lengkap (hanya path), tambahkan base URL Azure Storage
          if (!coverPhotoUrl.startsWith('http')) {
            coverPhotoUrl = 'https://medriumstorage.blob.core.windows.net/article-photos/' + coverPhotoUrl;
          }
          // Simpan ke IndexedDB juga
          await this.saveToIndexedDB(finalArticleId, title, arcsId, contentBlocks, coverPhotoUrl);
        }
      }
      await this.updateDraftStatus(finalArticleId, 'synced');
      if (onSyncSuccess) onSyncSuccess({ articleId: finalArticleId });
      return finalArticleId;

    } catch (error) {
      console.error('Error syncing draft to backend:', error);
      await this.updateDraftStatus(articleId, 'error');
      if (onSyncError) onSyncError(error);
      throw error;
    }
  }

  // Sync history to backend - perbaikan yang sama untuk history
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
        const lastHistorySyncedBlocks = this.lastHistorySyncedBlocks.get(draftKey) || [];
        const currentBlocks = draft.order.map(idx => draft.blocks[idx]);
        
        const changedBlocks = this._getChangedBlocks(currentBlocks, lastHistorySyncedBlocks);
        
        console.log(`Syncing ${changedBlocks.length} changed blocks out of ${currentBlocks.length} total blocks to history`);

        const saveHistoryPromises = changedBlocks.map(async (block) => {
          if (!block) return Promise.resolve();

          try {
            console.log(`Saving history for block ${block.id} using 'autosave' endpoint`);
            
            let response;
            if (block.type === 'image' && block.data) {
              const formData = new FormData();
              formData.append('article_id', finalArticleId || '');
              formData.append('type', block.type);
              formData.append('order', block.order);
              formData.append('is_current', 'true');
              formData.append('is_autosave', 'true');
              formData.append('temp_id', block.id);
              
              // PERBAIKAN: Sama seperti draft, prioritaskan file/blob
              if (block.data.file && (block.data.file instanceof File || block.data.file instanceof Blob)) {
                formData.append('file', block.data.file);
                // Tambahkan juga ke data[file] agar backend bisa mendeteksi
                formData.append('data[file]', block.data.file);
                console.log(`Sending file/blob for history block ${block.id}`);
              } else if (block.data.url) {
                // Jika sudah ada URL, gunakan sebagai referensi (gambar sudah diupload sebelumnya)
                console.log(`Using existing URL for history image block ${block.id}`);
              } else {
                // Jika tidak ada file dan tidak ada URL, skip atau beri peringatan
                console.warn(`History image block ${block.id} has no file/blob or URL to send`);
                return Promise.resolve(); // Skip block ini
              }
              
              // Kirim metadata gambar saja (tanpa URL)
              const imageData = {
                caption: block.data.caption || ''
              };
              // Kirim data sebagai array, bukan string
              Object.entries(imageData).forEach(([key, value]) => {
                formData.append(`data[${key}]`, value);
              });
              
              if (block.data.caption) {
                formData.append('caption', block.data.caption);
              }
              
              response = await axios.post('/api/paragraphs/drafts/autosave', formData, {
                headers: {
                  'Content-Type': 'multipart/form-data'
                }
              });
            } else {
              console.log(`Sending history data for block ${block.id} of type ${block.type}:`, block.data);
              response = await axios.post('/api/paragraphs/drafts/autosave', {
                article_id: finalArticleId || '',
                type: block.type,
                data: block.data || {},
                order: block.order,
                is_current: true,
                is_autosave: true,
                temp_id: block.id
              });
            }
            
            if (response.data && response.data.draft) {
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

        await Promise.all(saveHistoryPromises);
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
          contentBlocks: contentBlocks,
          coverPhotoUrl: autosave.cover_photo_url || null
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
      // Ensure IndexedDB is initialized before attempting operations
      if (!this.db) {
        await this.init();
      }
      const pendingDrafts = await this.getPendingDrafts();
      
      for (const draft of pendingDrafts) {
        const timeSinceLastAttempt = Date.now() - (draft.lastSyncAttempt || draft.timestamp);
        
        if (timeSinceLastAttempt > 5000) {
          try {
            await this.syncToBackend(draft.articleId || 'new');
          } catch (syncError) {
            console.warn('Failed to sync draft during retry:', syncError.message);
          }
        }
      }
    } catch (error) {
      console.warn('Error retrying failed syncs, likely due to database access issues:', error.message);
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
