<template>
  <div class="min-h-scree text-gray-900">
    <!-- Header -->
    <header class="bg-white shadow-sm py-6 px-6">
      <div class="container mx-auto max-w-7xl">
        <div class="flex justify-between items-center">
          <h1 class="text-3xl font-bold text-gray-900">My Stories</h1>
          <button 
            @click="createNewBook"
            class="px-6 py-3 bg-black text-white rounded-lg hover:bg-gray-800 transition-all shadow-md hover:shadow-lg flex items-center gap-2"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M10 5a1 1 0 011 1v3h3a1 1 0 110 2h-3v3a1 1 0 11-2 0v-3H6a1 1 0 110-2h3V6a1 1 0 011-1z" clip-rule="evenodd" />
            </svg>
            New Story
          </button>
        </div>
      </div>
    </header>
  
    <!-- Main Content -->
    <main class="container mx-auto px-4 py-8 max-w-7xl">
      <!-- Create Arc Modal -->
      <div v-if="showCreateArcModal" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
        <div class="bg-white rounded-lg w-full max-w-md p-6">
          <div class="flex justify-between items-center mb-4">
            <h3 class="text-lg font-medium text-gray-900">Create New Arc</h3>
            <button @click="showCreateArcModal = false" class="text-gray-400 hover:text-gray-500">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <form @submit.prevent="createArc">
            <div class="space-y-4">
              <div>
                <label for="arc-title" class="block text-sm font-medium text-gray-700 mb-1">Title</label>
                <input 
                  id="arc-title" 
                  v-model="newArc.title" 
                  type="text" 
                  required 
                  class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent"
                >
              </div>
              <div>
                <label for="arc-summary" class="block text-sm font-medium text-gray-700 mb-1">Summary</label>
                <textarea 
                  id="arc-summary" 
                  v-model="newArc.summary" 
                  rows="3" 
                  required 
                  class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent"
                ></textarea>
              </div>
            </div>
            <div class="mt-6 flex justify-end gap-3">
              <button 
                type="button" 
                @click="showCreateArcModal = false" 
                class="px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
              >
                Cancel
              </button>
              <button 
                type="submit" 
                class="px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-gray-900 hover:bg-gray-800"
              >
                Create Arc
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- Books List -->
      <div v-if="books.length > 0" class="grid gap-6 max-w-4xl mx-auto">
        <div 
          v-for="book in books" 
          :key="book.id" 
          class="bg-white rounded-xl overflow-hidden"
        >
          <div class="p-6">
            <div class="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <!-- Book Info -->
              <div class="flex items-start gap-5 flex-1 cursor-pointer" @click="editBook(book.id)">
                <div class="relative">
                  <img 
                    :src="book.photos[0]?.path ? `https://medriumstorage.blob.core.windows.net/article-photos/${book.photos[0].path}` : 'https://via.placeholder.com/150x200?text=Cover'" 
                    :alt="book.title" 
                    class="w-24 h-32 rounded-lg object-cover shadow-md border border-gray-200"
                  />
                  <div v-if="book.draft" class="absolute top-0 left-0 bg-gray-800 text-white text-xs font-bold px-2 py-1 rounded-br-lg rounded-tl-lg">
                    Draft
                  </div>
                </div>
                <div class="flex-1">
                  <h2 class="text-xl font-bold text-gray-900 mb-1">{{ book.title }}</h2>
                  <p class="text-gray-600 mb-3 line-clamp-1">{{ book.description || 'No description yet' }}</p>
                  <div class="flex flex-wrap gap-4 text-sm">
                    <span class="flex items-center gap-1 text-gray-700">
                      <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                      {{ book.total_read || 0 }} views
                    </span>
                    <span class="flex items-center gap-1 text-gray-700">
                      <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                      </svg>
                      {{ !isNaN(parseFloat(book.rating)) ? parseFloat(book.rating).toFixed(1) : '--' }} rating
                    </span>
                    <span class="flex items-center gap-1 text-gray-700">
                      <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      {{ book.total_articles || 0 }} articles
                    </span>
                  </div>
                </div>
              </div>

              <!-- Action Buttons -->
              <div class="flex flex-col gap-3">
                <div class="relative">
                  <button 
                    @click="toggleDropdown(book.id)"
                    class="w-full px-5 py-2.5 bg-black text-white rounded-lg hover:bg-gray-800 transition-all shadow-sm hover:shadow-md flex items-center justify-center gap-2 min-w-[180px]"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                    Continue Writing
                  </button>
                  
                  <!-- Arc Dropdown Menu -->
                  <div v-if="activeDropdown === book.id" class="absolute left-0 right-0 mt-1 w-full bg-white rounded-lg shadow-xl border border-gray-200 z-10 overflow-hidden">
                    <div class="py-1">
                      <div v-if="bookArcs[book.id] && bookArcs[book.id].length > 0">
                        <button 
                          v-for="(arc, index) in bookArcs[book.id]" 
                          :key="arc.id"
                          @click="navigateToArc(book.id, arc.id)"
                          class="w-full text-left px-4 py-2.5 hover:bg-gray-50 flex items-center gap-2 text-gray-700"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                          </svg>
                          Arc {{ index + 1 }}
                        </button>
                      </div>
                      <button 
                        @click="createNewArc(book.id)"
                        class="w-full text-left px-4 py-2.5 hover:bg-gray-50 flex items-center gap-2 text-gray-700 border-t border-gray-100"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                        </svg>
                        Create New Arc
                      </button>
                    </div>
                  </div>
                </div>

                <!-- Settings Button -->
                <div class="relative">
                  <button 
                    @click="toggleSettings(book.id)"
                    class="px-3 py-2.5 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-all flex items-center justify-center"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
                    </svg>
                  </button>

                  <!-- Settings Dropdown -->
                  <div v-if="activeSettings === book.id" class="absolute right-0 mt-1 w-48 bg-white rounded-lg shadow-xl border border-gray-200 z-10 overflow-hidden">
                    <div class="py-1">
                      <button 
                        @click="deleteBook(book.id)"
                        class="w-full text-left px-4 py-2.5 hover:bg-gray-50 flex items-center gap-2 text-red-600"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                        Delete Book
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div class="my-8 border-t border-gray-200"></div>
        </div>
      </div>
  
      <!-- Loading State -->
      <div v-else-if="loading" class="flex justify-center items-center h-64">
        <div class="flex flex-col items-center">
          <div class="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-gray-800 mb-4"></div>
          <p class="text-gray-600">Loading your stories...</p>
        </div>
      </div>

      <!-- Empty State -->
      <div v-else class="text-center py-16">
        <div class="max-w-md mx-auto">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-16 w-16 mx-auto text-gray-400 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
          </svg>
          <h3 class="text-2xl font-semibold text-gray-800 mb-2">No Stories Yet</h3>
          <p class="text-gray-600 mb-6">Start your writing journey by creating your first story today!</p>
          <button 
            @click="createNewBook"
            class="px-8 py-3 bg-black text-white rounded-lg hover:bg-gray-800 transition-all shadow-md hover:shadow-lg inline-flex items-center gap-2"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M10 5a1 1 0 011 1v3h3a1 1 0 110 2h-3v3a1 1 0 11-2 0v-3H6a1 1 0 110-2h3V6a1 1 0 011-1z" clip-rule="evenodd" />
            </svg>
            Create Your First Story
          </button>
        </div>
      </div>
    </main>
  </div>
</template>

<script>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import axios from '../../../../axios';

export default {
    setup() {
    const router = useRouter();
    const books = ref([]);
    const loading = ref(true);
    const activeDropdown = ref(null);
    const activeSettings = ref(null);
    const bookArcs = ref({});
    const showCreateArcModal = ref(false);
    const newArc = ref({ title: '', summary: '' });
    const selectedBookId = ref(null);

    const fetchBooks = async () => {
        try {
            const response = await axios.get('/api/books/user-books');
            books.value = response.data.books;
            // Fetch arcs for each book
            for (const book of books.value) {
                await fetchArcsForBook(book.id);
            }
        } catch (error) {
            console.error('Error fetching books:', error);
        } finally {
            loading.value = false;
        }
    };

    const fetchArcsForBook = async (bookId) => {
        try {
            const response = await axios.get(`/api/books/${bookId}/arcs`);
            bookArcs.value[bookId] = response.data.arcs;
        } catch (error) {
            console.error('Error fetching arcs:', error);
            bookArcs.value[bookId] = [];
        }
    };

    const toggleDropdown = (bookId) => {
        activeDropdown.value = activeDropdown.value === bookId ? null : bookId;
    };

    const toggleSettings = (bookId) => {
        activeSettings.value = activeSettings.value === bookId ? null : bookId;
    };

    const navigateToArc = (bookId, arcId) => {
        window.location.href = `/my-story/${bookId}/edit?tab=content&arc=${arcId}`;
        activeDropdown.value = null;
    };

    const createNewArc = (bookId) => {
        selectedBookId.value = bookId;
        showCreateArcModal.value = true;
        activeDropdown.value = null;
    };

    const createArc = async () => {
        try {
            const response = await axios.post(`/api/books/${selectedBookId.value}/arcs`, {
                title: newArc.value.title,
                summary: newArc.value.summary
            });
            
            // Refresh arcs list
            await fetchArcsForBook(selectedBookId.value);
            
            // Close modal and reset form
            showCreateArcModal.value = false;
            newArc.value = { title: '', summary: '' };
            
            // Navigate to edit story with content tab and new arc
            window.location.href = `/my-story/${selectedBookId.value}/edit?tab=content&arc=${response.data.arc.id}`;
        } catch (error) {
            console.error('Error creating arc:', error);
        }
    };

    const viewBook = (bookId) => {
        window.location.href = `/book/${bookId}`;
        activeDropdown.value = null;
    };

    const editBook = (bookId) => {
        window.location.href = `/my-story/${bookId}/edit`;
        activeDropdown.value = null;
    };

    const createNewBook = () => {
        window.location.href = '/create-book';
    };

    const deleteBook = async (bookId) => {
        if (confirm('Are you sure you want to delete this book?')) {
            try {
                await axios.delete(`/api/books/${bookId}`);
                books.value = books.value.filter(book => book.id !== bookId);
                activeSettings.value = null;
            } catch (error) {
                console.error('Error deleting book:', error);
            }
        }
    };

    onMounted(() => {
        fetchBooks();
        // Close dropdowns when clicking outside
        document.addEventListener('click', (e) => {
            if (!e.target.closest('.relative')) {
                activeDropdown.value = null;
                activeSettings.value = null;
            }
        });
    });

    return {
        books,
        loading,
        activeDropdown,
        activeSettings,
        bookArcs,
        showCreateArcModal,
        newArc,
        toggleDropdown,
        toggleSettings,
        viewBook,
        editBook,
        createNewBook,
        navigateToArc,
        createNewArc,
        createArc,
        deleteBook
    };
}
};
</script>

<style>
/* Smooth transitions for dropdown */
.dropdown-enter-active,
.dropdown-leave-active {
  transition: all 0.2s ease;
}
.dropdown-enter-from,
.dropdown-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}

/* Line clamping for description */
.line-clamp-1 {
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* Fix dropdown visibility */
.overflow-visible {
  overflow: visible !important;
}

/* Tinggi z-index */
.z-50 {
  z-index: 50;
}

/* Pastikan parent tidak memotong */
.relative {
  position: relative;
  overflow: visible;
}

.absolute {
  position: absolute;
}
</style>