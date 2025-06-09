<template>
    <div class="min-h-screen bg-white text-gray-900">
      <!-- Profile Header Section -->
      <div class="flex flex-col items-center py-8 border-b border-gray-200">
        <div class="relative mb-4 group">
          <img 
            :src="photoPreview || (profile.photo ? `https://medriumstorage.blob.core.windows.net/article-photos/${profile.photo}` : 'https://placehold.co/150x150')"
            alt="Profile Photo"
            class="w-32 h-32 rounded-full object-cover border-4 border-white shadow-lg cursor-pointer"
            @click="isEditing && triggerPhotoInput()"
          >
          <input type="file" ref="photoInput" @change="handlePhotoChange" accept="image/*" style="display:none" />
          <div v-if="isEditing" class="absolute inset-0 flex items-center justify-center bg-black bg-opacity-50 rounded-full opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
            @click="triggerPhotoInput"
          >
            <span class="text-white text-sm font-medium">Change Photo</span>
          </div>
        </div>
        
        <div class="text-center">
          <div v-if="isEditing">
            <input 
              v-model="editForm.name" 
              class="text-2xl font-bold text-center border-b border-gray-300 focus:outline-none focus:border-black bg-transparent mb-1"
            />
          </div>
          <h1 v-else class="text-2xl font-bold">{{ profile.name }}</h1>
          <div v-if="isEditing">
            <input 
              v-model="editForm.username" 
              class="text-gray-600 text-center border-b border-gray-300 focus:outline-none focus:border-black bg-transparent"
              prepend="@"
            />
          </div>
          <p v-else class="text-gray-600">@{{ profile.username }}</p>
        </div>
        
        <div class="flex gap-6 mt-4">
          <div class="text-center">
            <p class="font-semibold">{{ profile.book_count }}</p>
            <p class="text-sm text-gray-500">Works</p>
          </div>
          <div class="text-center">
            <p class="font-semibold">{{ profile.readingListCount }}</p>
            <p class="text-sm text-gray-500">Reading List</p>
          </div>
          <div class="text-center">
            <p class="font-semibold">{{ profile.user_followers }}</p>
            <p class="text-sm text-gray-500">Followers</p>
          </div>
          <div class="text-center">
            <p class="font-semibold">{{ profile.following }}</p>
            <p class="text-sm text-gray-500">Following</p>
          </div>
        </div>
      </div>
  
      <!-- Navigation Tabs -->
      <div class="border-b border-gray-200" v-if="!isEditing">
        <nav class="flex justify-center -mb-px">
          <button 
            @click="activeTab = 'about'"
            :class="{'border-black text-black': activeTab === 'about', 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300': activeTab !== 'about'}"
            class="whitespace-nowrap py-4 px-6 border-b-2 font-medium text-sm"
          >
            About
          </button>
          <button 
            @click="activeTab = 'following'"
            :class="{'border-black text-black': activeTab === 'following', 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300': activeTab !== 'following'}"
            class="whitespace-nowrap py-4 px-6 border-b-2 font-medium text-sm"
          >
            Following
          </button>
          <button 
            @click="activeTab = 'reading-list'"
            :class="{'border-black text-black': activeTab === 'reading-list', 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300': activeTab !== 'reading-list'}"
            class="whitespace-nowrap py-4 px-6 border-b-2 font-medium text-sm"
          >
            Reading List
          </button>
          <button 
            v-if="isCurrentUser"
            @click="toggleEditMode"
            :class="{'border-black text-black': isEditing, 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300': !isEditing}"
            class="whitespace-nowrap py-4 px-6 border-b-2 font-medium text-sm"
          >
            {{ isEditing ? 'Cancel Editing' : 'Edit Profile' }}
          </button>
        </nav>
      </div>
  
      <!-- Edit Profile Inline Form -->
      <div v-if="isEditing" class="max-w-4xl mx-auto py-8 px-4 space-y-6">
        <h2 class="text-xl font-semibold">Edit Profile Information</h2>
        <!-- About/Bio Field -->
        <div>
          <label for="about" class="block text-sm font-medium text-gray-700">About</label>
          <textarea 
            id="about" 
            v-model="editForm.about" 
            rows="4" 
            class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-black focus:border-black"
          ></textarea>
        </div>
        <!-- Location Field -->
        <div>
          <label for="location" class="block text-sm font-medium text-gray-700">Location</label>
          <input 
            type="text" 
            id="location" 
            v-model="editForm.location" 
            class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-black focus:border-black"
          >
        </div>
        <!-- Save/Cancel Buttons -->
        <div class="flex justify-end space-x-3 pt-4">
          <button 
            @click="toggleEditMode"
            class="px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-black"
          >
            Cancel
          </button>
          <button 
            @click="confirmSave"
            class="px-4 py-2 bg-black text-white border border-transparent rounded-md shadow-sm text-sm font-medium hover:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-black"
          >
            Save Changes
          </button>
        </div>
      </div>
  
      <!-- Tab Content -->
      <div class="max-w-4xl mx-auto py-8 px-4" v-if="!isEditing">
        <!-- About Tab -->
        <div v-if="activeTab === 'about'" class="space-y-4">
          <h2 class="text-xl font-semibold">About</h2>
          <p class="text-gray-700 whitespace-pre-line">{{ profile.about || 'No bio yet.' }}</p>
          
          <div v-if="profile.location" class="flex items-center text-gray-600 mt-4">
            <svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"></path>
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"></path>
            </svg>
            <span>{{ profile.location }}</span>
          </div>
        </div>
  
        <!-- Following Tab -->
        <div v-if="activeTab === 'following'" class="space-y-4">
          <h2 class="text-xl font-semibold mb-6">Following</h2>
          <div v-if="following.length > 0" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div v-for="user in following" :key="user.id" 
              class="flex items-center space-x-4 p-4 bg-white">
              <img 
                :src="user.photo ? `https://medriumstorage.blob.core.windows.net/article-photos/${user.photo}` : 'https://placehold.co/40x40'" 
                :alt="user.username"
                class="w-12 h-12 rounded-full object-cover border-2 border-gray-100"
              >
              <div class="flex-1 min-w-0">
                <p class="text-sm font-medium text-gray-900 truncate">@{{ user.username }}</p>
                <a 
                  :href="`/profile/${user.id}`"
                  class="text-xs text-blue-600 hover:text-blue-800"
                >
                  Lihat Profil
                </a>
              </div>
            </div>
          </div>
          <div v-else class="text-center py-8">
            <p class="text-gray-500">Belum mengikuti siapapun.</p>
          </div>
        </div>
  
        <!-- Reading List Tab -->
        <div v-if="activeTab === 'reading-list'" class="space-y-4">
          <BookReadingList
            :readingList="readingList"
            :statusClasses="statusClasses"
            :formatDate="formatDate"
          />
        </div>
      </div>
  
      <!-- Confirmation Modal -->
      <div v-if="showConfirmationModal" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
        <div class="bg-white rounded-lg p-6 max-w-md w-full">
          <h3 class="text-lg font-medium mb-4">Confirm Changes</h3>
          <p class="text-gray-700">Are you sure you want to save these changes?</p>
          <div class="mt-4 flex justify-end space-x-3">
            <button 
              @click="showConfirmationModal = false"
              class="px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button 
              @click="saveProfile"
              class="px-4 py-2 bg-black text-white border border-transparent rounded-md shadow-sm text-sm font-medium hover:bg-gray-800"
            >
              Confirm
            </button>
          </div>
        </div>
      </div>
    </div>
  </template>
  
  <script>
  import { ref, onMounted, reactive, watch } from 'vue'
  import { useRoute } from 'vue-router'
  import axios from '../../../axios'
  import BookReadingList from './book-reading-list.vue'
  import { userState } from '../../../components/store/auth-state.js'
  
  export default {
    components: {
      BookReadingList
    },
    setup() {
      const activeTab = ref('about')
      const isEditing = ref(false)
      const showConfirmationModal = ref(false)
      const photoInput = ref(null)
      const photoPreview = ref('')
      const isCurrentUser = ref(false)

      const route = useRoute()
      const userId = route.params.userId
  
      const profile = reactive({
        name: '',
        username: '',
        photo: '',
        about: '',
        location: '',
        book_count: 0,
        readingListCount: 0,
        user_followers: 0,
        following: 0
      })
  
      const editForm = reactive({
        name: '',
        username: '',
        photo: '',
        about: '',
        location: '',
        social_media: '',
        personal_website: ''
      })
  
      const following = ref([])
      const readingList = ref([])
  
      // Watch untuk perubahan userState
      watch(() => userState.user, (newUser) => {
        isCurrentUser.value = newUser && newUser.id.toString() === userId
      }, { immediate: true })
  
      const fetchProfile = async (userId) => {
        try {
          const response = await axios.get(`/api/user/${userId}?_=${new Date().getTime()}`);

          Object.assign(profile, response.data.data);
          following.value = response.data.data.following_users || [];
          Object.assign(editForm, {
            name: response.data.data.name,
            username: response.data.data.username,
            photo: response.data.data.photo,
            about: response.data.data.about || '',
            location: response.data.data.location || '',
            social_media: response.data.data.social_media || '',
            personal_website: response.data.data.personal_website || ''
          });
        } catch (error) {
          console.error('Error fetching profile:', error);
        }
      }
  
      const fetchReadingList = async () => {
        try {
          const response = await axios.get('/api/users/reading-list')
          readingList.value = response.data
        } catch (error) {
          console.error('Error fetching reading list:', error)
        }
      }
  
      const triggerPhotoInput = () => {
        if (photoInput.value) photoInput.value.click()
      }
  
      const handlePhotoChange = (event) => {
        const file = event.target.files[0]
        if (file) {
          editForm.photo = file
          photoPreview.value = URL.createObjectURL(file)
        }
      }
  
      const toggleEditMode = () => {
        isEditing.value = !isEditing.value;
        if (!isEditing.value) {
          // Reset form if canceling
          Object.assign(editForm, {
            name: profile.name,
            username: profile.username,
            photo: profile.photo,
            about: profile.about || '',
            location: profile.location || '',
            social_media: profile.social_media || '',
            personal_website: profile.personal_website || ''
          });
          photoPreview.value = '';
        }
      }
  
      const confirmSave = () => {
        showConfirmationModal.value = true
      }
  
  
      const saveProfile = async () => {
        try {
          const formData = new FormData();
          
          if (!editForm.name.trim() || !editForm.username.trim()) {
            alert('Name and username are required!');
            return;
          }
          formData.append('name', editForm.name.trim());
          formData.append('username', editForm.username.trim());
          
          // Ensure about field is included even if empty
          console.log('About value:', editForm.about);
          console.log('Form data about:', formData.get('about'));
          formData.append('about', editForm.about ? editForm.about.trim() : '');
          formData.append('location', editForm.location ? editForm.location.trim() : '');
          formData.append('social_media', editForm.social_media ? editForm.social_media.trim() : '');
          formData.append('personal_website', editForm.personal_website ? editForm.personal_website.trim() : '');
          
          // Jika ada file foto
          if (editForm.photo instanceof File) {
            formData.append('photo', editForm.photo);
          }

          formData.append('_method', 'PUT');

          const response = await axios.post(`/api/user/edit-profile/${userId}`, formData, {
            headers: {
              'Content-Type': 'multipart/form-data'
            }
          });

          // Update profile dengan data yang benar-benar kembali dari server
          Object.assign(profile, response.data.data);
          Object.assign(editForm, response.data.data);
          
          photoPreview.value = '';
          showConfirmationModal.value = false;
          isEditing.value = false;
          window.location.reload();
        } catch (error) {
          console.error('Error saving profile:', error.response?.data || error.message);
        }
      }
  
      const statusClasses = (status) => {
        switch (status.toLowerCase()) {
          case 'reading':
            return 'bg-blue-100 text-blue-800'
          case 'completed':
            return 'bg-green-100 text-green-800'
          case 'on hold':
            return 'bg-yellow-100 text-yellow-800'
          case 'dropped':
            return 'bg-red-100 text-red-800'
          case 'plan to read':
            return 'bg-purple-100 text-purple-800'
          default:
            return 'bg-gray-100 text-gray-800'
        }
      }
  
      const formatDate = (dateString) => {
        if (!dateString) return 'Never'
        const options = { year: 'numeric', month: 'short', day: 'numeric' }
        return new Date(dateString).toLocaleDateString(undefined, options)
      }
  
      onMounted(() => {
        fetchProfile(userId)
        fetchReadingList()
      })
  
      return {
        activeTab,
        isEditing,
        showConfirmationModal,
        photoInput,
        profile,
        editForm,
        following,
        readingList,
        triggerPhotoInput,
        handlePhotoChange,
        toggleEditMode,
        confirmSave,
        saveProfile,
        statusClasses,
        formatDate,
        photoPreview,
        isCurrentUser
      }
    }
  }
  </script>