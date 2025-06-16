<template>
  <div>
    <div class="flex justify-between items-center mb-6">
      <h2 class="text-xl font-bold text-gray-900">Character Details</h2>
      <button
        @click="addCharacter"
        class="px-4 py-2 bg-gray-900 text-white rounded-md hover:bg-gray-800 transition text-sm font-medium flex items-center"
      >
        <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"></path>
        </svg>
        Add Character
      </button>
    </div>

    <div v-if="story.characters.length === 0" class="text-center py-12 bg-gray-50 rounded-lg border border-gray-200">
      <svg class="w-12 h-12 mx-auto text-gray-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path>
      </svg>
      <h3 class="text-lg font-medium text-gray-900 mb-2">No Characters Added</h3>
      <p class="text-gray-500 mb-4">Add characters to your story to help readers connect with your narrative.</p>
      <button
        @click="addCharacter"
        class="px-4 py-2 bg-gray-900 text-white rounded-md hover:bg-gray-800 transition text-sm font-medium"
      >
        Add Your First Character
      </button>
    </div>

    <div v-else class="space-y-6">
      <div v-for="(character, index) in story.characters" :key="index" class="bg-white overflow-hidden">
        <div class="p-6">
          <div class="flex justify-between items-start mb-4">
            <div class="flex-1">
              <div class="flex items-center gap-4">
                <!-- Character Photo -->
                <div class="w-24 h-24 flex-shrink-0">
                  <div class="relative bg-gray-50 rounded-lg border border-gray-200 overflow-hidden aspect-square">
                    <div v-if="!character.photo" class="flex items-center justify-center h-full">
                      <button 
                        @click="openFileInput(index)"
                        class="flex flex-col items-center text-gray-400 hover:text-gray-600 text-xs"
                      >
                        <svg class="w-8 h-8 mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path>
                        </svg>
                        <span>Add Photo</span>
                      </button>
                    </div>
                    <img v-else :src="character.photo" alt="Character preview" class="h-full w-full object-cover">
                    <input 
                      type="file" 
                      :ref="el => fileInputs[index] = el"
                      class="hidden" 
                      accept="image/*"
                      @change="(e) => handlePhotoUpload(e, index)"
                    >
                    <button 
                      v-if="character.photo"
                      @click="removePhoto(index)"
                      class="absolute top-1 right-1 bg-white rounded-full p-1 shadow-sm hover:bg-gray-50"
                    >
                      <svg class="h-4 w-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
                      </svg>
                    </button>
                  </div>
                </div>

                <!-- Character Info -->
                <div class="flex-1 space-y-4">
                  <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Character Name *</label>
                    <input
                      v-model="character.name"
                      type="text"
                      class="w-full px-3 py-2 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-gray-400"
                      placeholder="Enter character name"
                      required
                      maxlength="100"
                    >
                  </div>

                  <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Role</label>
                    <input
                      v-model="character.role"
                      type="text"
                      class="w-full px-3 py-2 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-gray-400"
                      placeholder="Enter character role (e.g., Protagonist, Antagonist)"
                      maxlength="100"
                    >
                  </div>
                </div>

                <!-- Delete Button -->
                <button 
                  @click="removeCharacter(index)"
                  class="text-gray-400 hover:text-gray-600"
                >
                  <svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                  </svg>
                </button>
              </div>

              <!-- Description -->
              <div class="mt-4">
                <label class="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  v-model="character.description"
                  rows="3"
                  class="w-full px-3 py-2 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-gray-400"
                  placeholder="Describe your character's personality, background, and role in the story..."
                  maxlength="1000"
                ></textarea>
                <div class="text-right text-xs text-gray-400 mt-1">
                  {{ character.description?.length || 0 }}/1000
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { ref } from 'vue';

export default {
  props: {
    story: {
      type: Object,
      required: true
    }
  },
  emits: ['update:story'],
  setup(props, { emit }) {
    const fileInputs = ref([]);

    const addCharacter = () => {
      props.story.characters.push({
        name: '',
        role: '',
        description: '',
        photo: null,
        photoFile: null
      });
      emit('update:story', props.story);
    };

    const removeCharacter = (index) => {
      if (confirm('Are you sure you want to remove this character?')) {
        props.story.characters.splice(index, 1);
        emit('update:story', props.story);
      }
    };

    const openFileInput = (index) => {
      fileInputs.value[index].click();
    };

    const handlePhotoUpload = (event, index) => {
      const files = event.target.files;
      if (files && files.length > 0) {
        props.story.characters[index].photoFile = files[0];
        const reader = new FileReader();
        reader.onload = (e) => {
          props.story.characters[index].photo = e.target.result;
          emit('update:story', props.story);
        };
        reader.readAsDataURL(files[0]);
      }
    };

    const removePhoto = (index) => {
      props.story.characters[index].photo = null;
      props.story.characters[index].photoFile = null;
      emit('update:story', props.story);
    };

    return {
      fileInputs,
      addCharacter,
      removeCharacter,
      openFileInput,
      handlePhotoUpload,
      removePhoto
    };
  }
};
</script> 