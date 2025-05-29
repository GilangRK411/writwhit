<template>
  <transition name="fade">
    <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div class="bg-white rounded-2xl p-8 w-full max-w-md shadow-xl animate-pop">
        <h3 class="text-xl font-bold mb-4 text-center">Select Your Preferences</h3>
        <p class="text-sm text-gray-500 mb-4 text-center">Choose 1 to 3 categories</p>
        <div class="flex flex-wrap gap-2 justify-center mb-2">
          <button
            v-for="category in categories"
            :key="category.id"
            type="button"
            @click="toggleCategory(category.id)"
            :class="[
              'px-5 py-2 rounded-full border text-sm font-medium transition-all duration-150',
              selectedCategories.includes(category.id)
                ? 'bg-black text-white border-black shadow-md'
                : 'bg-gray-100 text-gray-700 border-gray-300 hover:bg-gray-200'
            ]"
            :disabled="selectedCategories.length >= 3 && !selectedCategories.includes(category.id)"
          >
            {{ category.name }}
          </button>
        </div>
        <div v-if="error" class="text-sm text-red-600 mt-2 text-center">{{ error }}</div>
        <div class="mt-6 flex justify-end space-x-3">
          <button
            @click="$emit('cancel')"
            class="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            @click="submitSelection"
            class="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-black hover:bg-gray-800"
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  </transition>
</template>

<script>
export default {
  props: {
    categories: {
      type: Array,
      required: true
    }
  },
  data() {
    return {
      selectedCategories: [],
      error: null
    }
  },
  methods: {
    toggleCategory(id) {
      if (this.selectedCategories.includes(id)) {
        this.selectedCategories = this.selectedCategories.filter(cid => cid !== id);
      } else if (this.selectedCategories.length < 3) {
        this.selectedCategories.push(id);
      }
    },
    submitSelection() {
      if (this.selectedCategories.length < 1) {
        this.error = 'Please select at least 1 category';
        return;
      }
      if (this.selectedCategories.length > 3) {
        this.error = 'Maximum 3 categories allowed';
        return;
      }
      this.$emit('selected', this.selectedCategories);
    }
  }
}
</script>

<style scoped>
.fade-enter-active, .fade-leave-active {
  transition: opacity 0.2s;
}
.fade-enter, .fade-leave-to {
  opacity: 0;
}
@keyframes pop {
  0% { transform: scale(0.95); opacity: 0; }
  100% { transform: scale(1); opacity: 1; }
}
.animate-pop {
  animation: pop 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}
</style>