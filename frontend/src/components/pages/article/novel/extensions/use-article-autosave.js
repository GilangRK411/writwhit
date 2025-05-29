import { ref, watch, onMounted } from 'vue'
import { debounce } from 'lodash'
import axios from '../../../../../axios'

export function useArticleAutoSave(editor, title) {
  const saving = ref(false)
  const error = ref(null)
  const articleId = ref(null)
  const isOnline = ref(navigator.onLine)
  const isSyncing = ref(false)
  let db = null

  // 1. Initialize IndexedDB
  const initDB = () => {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('ArticleDraftsDB', 2)

      request.onerror = () => reject(request.error)

      request.onsuccess = () => {
        db = request.result
        resolve()
      }

      request.onupgradeneeded = (event) => {
        const db = event.target.result
        
        if (!db.objectStoreNames.contains('drafts')) {
          const store = db.createObjectStore('drafts', { keyPath: 'id' })
          store.createIndex('syncStatus', 'syncStatus', { unique: false })
        }
        
        // Add sync status in version 2
        if (event.oldVersion < 2) {
          const transaction = event.target.transaction
          const store = transaction.objectStore('drafts')
          store.getAll().onsuccess = (e) => {
            const drafts = e.target.result
            drafts.forEach(draft => {
              draft.syncStatus = 'synced'
              store.put(draft)
            })
          }
        }
      }
    })
  }

  // 2. Save to IndexedDB with sync status
  const saveToIndexedDB = debounce(async (syncStatus = 'pending') => {
    if (!db) await initDB()
    
    const content = editor.getHTML()
    const draft = { 
      id: 'current-draft',
      title: title.value,
      content,
      articleId: articleId.value,
      updatedAt: new Date().toISOString(),
      syncStatus
    }

    return new Promise((resolve, reject) => {
      const transaction = db.transaction('drafts', 'readwrite')
      const store = transaction.objectStore('drafts')
      store.put(draft)
      
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
    })
  }, 1000)

  // 3. Background Sync Registration
  const registerBackgroundSync = async () => {
    if ('serviceWorker' in navigator && 'SyncManager' in window) {
      const registration = await navigator.serviceWorker.ready
      try {
        await registration.sync.register('sync-draft')
        console.log('Background Sync registered')
      } catch (e) {
        console.error('Background Sync registration failed:', e)
      }
    }
  }

  // 4. Sync with server
  const syncWithServer = async () => {
    if (!isOnline.value) return

    try {
      if (!db) await initDB()
      
      const draft = await new Promise((resolve, reject) => {
        const transaction = db.transaction('drafts', 'readonly')
        const store = transaction.objectStore('drafts')
        const request = store.get('current-draft')
        
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })

      if (draft && draft.syncStatus === 'pending') {
        saving.value = true
        const response = await axios.post('/api/articles/autosave', {
          title: draft.title,
          content: draft.content,
          article_id: draft.articleId, // Match Laravel's expected field name
        })
        
        articleId.value = response.data.draft.article_id
        await saveToIndexedDB('synced')
        console.log('Draft synced with server')
      }
    } catch (e) {
      console.error('Sync failed:', e)
      throw e
    } finally {
      saving.value = false
      isSyncing.value = false
    }
  }

  // 5. Network status detection
  const updateNetworkStatus = () => {
    isOnline.value = navigator.onLine
    if (isOnline.value) {
      syncWithServer()
    }
  }

  // 6. Load draft with auto-sync - Updated for new backend
  const loadDraft = async () => {
    try {
      if (!db) await initDB()
      
      const draft = await new Promise((resolve, reject) => {
        const transaction = db.transaction('drafts', 'readonly')
        const store = transaction.objectStore('drafts')
        const request = store.get('current-draft')

        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })

      if (draft) {
        title.value = draft.title || ''
        editor.commands.setContent(draft.content || '')
        articleId.value = draft.articleId || null
        
        if (draft.syncStatus === 'pending' && isOnline.value) {
          syncWithServer()
        }
      } else {
        // Try to load server draft if no local draft exists
        await loadServerDraft()
      }
    } catch (e) {
      console.warn('Failed to load draft:', e)
    }
  }

  // New: Load draft from server
  const loadServerDraft = async () => {
    try {
      const response = await axios.get('/api/articles/autosave')
      if (response.data.drafts.length > 0) {
        const latestDraft = response.data.drafts[0]
        title.value = latestDraft.title
        editor.commands.setContent(latestDraft.content)
        articleId.value = latestDraft.article_id
        
        // Save to IndexedDB
        await saveToIndexedDB('synced')
      }
    } catch (e) {
      console.warn('No server draft found or error loading:', e)
    }
  }

  // 7. Auto-save triggers
  watch(
    () => [editor.getHTML(), title.value],
    () => {
      saveToIndexedDB()
      autoSaveToServer()
    }
  )

  // 8. Initialize
  onMounted(() => {
    window.addEventListener('online', updateNetworkStatus)
    window.addEventListener('offline', updateNetworkStatus)
    
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').then(registration => {
        console.log('ServiceWorker registered')
        registerBackgroundSync();
        
        navigator.serviceWorker.addEventListener('message', event => {
          if (event.data.type === 'SYNC_DRAFT') {
            syncWithServer()
          }
        })
      })
    }
  })

  // Updated auto-save to match new backend endpoint
  const autoSaveToServer = debounce(async () => {
    if (!isOnline.value) return
    
    isSyncing.value = true
    saving.value = true
    error.value = null
    try {
      const content = editor.getHTML()
      
      // Updated endpoint and payload structure
      const response = await axios.post('/api/articles/autosave', {
        title: title.value,
        content,
        article_id: articleId.value, // Optional for existing articles
      })
      
      // Updated response handling
      articleId.value = response.data.draft.article_id
      await saveToIndexedDB('synced')
      console.log('Auto saved to server')
    } catch (e) {
      error.value = e.message
      console.error('Auto save error:', e)
      await saveToIndexedDB('pending') // Mark as pending for retry
      await registerBackgroundSync()
    } finally {
      saving.value = false
    }
  }, 3000)

   // Clear draft - Updated to match new backend
   const clearDraft = async () => {
    try {
      if (!db) await initDB()
      
      await new Promise((resolve, reject) => {
        const transaction = db.transaction('drafts', 'readwrite')
        const store = transaction.objectStore('drafts')
        const request = store.delete('current-draft')

        request.onsuccess = () => resolve()
        request.onerror = () => reject(request.error)
      })
      
      // Also delete from server if we have an articleId
      if (articleId.value) {
        try {
          await axios.delete(`/api/articles/autosave/${articleId.value}`)
        } catch (e) {
          console.warn('Failed to delete server draft:', e)
        }
      }
      
      articleId.value = null
    } catch (e) {
      console.error('Failed to clear draft:', e)
    }
  }


  return {
    saving,
    error,
    isOnline,
    loadDraft,
    clearDraft,
    syncWithServer,
    articleId
  }
}