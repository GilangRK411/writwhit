<template>
  <div class="space-y-4">
    <h2 class="text-xl font-semibold">Reading List</h2>
    <div class="overflow-x-auto">
      <table class="min-w-full divide-y divide-gray-200">
        <thead class="bg-gray-50">
          <tr>
            <th scope="col" class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Title</th>
            <th scope="col" class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Author</th>
            <th scope="col" class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
            <th scope="col" class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Last Read</th>
          </tr>
        </thead>
        <tbody class="bg-white divide-y divide-gray-200">
          <tr v-for="(book, index) in readingList" :key="index" class="hover:bg-gray-50">
            <td class="px-6 py-4 whitespace-nowrap">
              <div class="flex items-center">
                <div class="flex-shrink-0 h-10 w-10">
                  <img class="h-10 w-10 rounded" :src="book.cover || 'https://placehold.co/40x40'" alt="Book cover">
                </div>
                <div class="ml-4">
                  <div class="text-sm font-medium text-gray-900">{{ book.title }}</div>
                  <div class="text-sm text-gray-500">{{ book.genre }}</div>
                </div>
              </div>
            </td>
            <td class="px-6 py-4 whitespace-nowrap">
              <div class="text-sm text-gray-900">{{ book.author }}</div>
            </td>
            <td class="px-6 py-4 whitespace-nowrap">
              <span :class="statusClasses(book.status)" class="px-2 inline-flex text-xs leading-5 font-semibold rounded-full">
                {{ book.status }}
              </span>
            </td>
            <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
              {{ formatDate(book.lastRead) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="readingList.length === 0" class="text-gray-500">Your reading list is empty.</p>
  </div>
</template>

<script setup>
const props = defineProps({
  readingList: {
    type: Array,
    required: true
  },
  statusClasses: {
    type: Function,
    required: true
  },
  formatDate: {
    type: Function,
    required: true
  }
})
</script>
