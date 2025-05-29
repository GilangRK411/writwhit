import { ref } from 'vue';
import axios from '../../../../../axios';

export default function useCategory() {
  const categories = ref([]);
  const selectedCategories = ref([]);
  const loading = ref(false);
  const error = ref(null);

  const toggleCategory = (id) => {
    const idx = selectedCategories.value.indexOf(id)
    if (idx === -1) selectedCategories.value.push(id)
    else selectedCategories.value.splice(idx, 1)
    console.log(`Removed: ${id}`);
  };

  const fetchCategories = async () => {
    loading.value = true
    error.value = null
    try {
      const response = await axios.get('/api/categories')
      // Tambahkan log untuk debug
      console.log('Category response:', response.data)
      // Perbaiki assign di sini:
      categories.value = response.data.data
    } catch (err) {
      error.value = 'Gagal memuat kategori'
      console.error(err)
    } finally {
      loading.value = false
    }
  }


  const initializeCategories = async () => {
    if (categories.value.length === 0) {
      await fetchCategories();
    }
  };

  // Fungsi tambahan untuk mengelola pilihan multi-select
  const toggleCategorySelection = (id) => {
    if (selectedCategories.value.includes(id)) {
      selectedCategories.value = selectedCategories.value.filter(catId => catId !== id);
    } else {
      selectedCategories.value.push(id);
    }
  };

  const clearSelectedCategories = () => {
    selectedCategories.value = [];
  };

  initializeCategories();

  return {
    categories,
    selectedCategories,
    loading,
    error,
    fetchCategories,
    toggleCategory,
    initializeCategories,
    toggleCategorySelection,
    clearSelectedCategories,
  };
}