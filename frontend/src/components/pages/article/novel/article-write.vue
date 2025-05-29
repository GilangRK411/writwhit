<template>
  <div class="p-3 w-[97%] max-w-full mx-auto">

    <div class="flex gap-8">
      <!-- Left Column: Title & Cover Photo -->
      <div class="flex flex-col w-1/5 space-y-4 items-center">
        <input v-model="title" placeholder="Title" class="w-full text-2xl font-bold border-b p-2 mb-4" />

        <!-- Cover Photo Upload Modern -->
        <div class="flex flex-col items-center w-full">
          <label class="block text-sm font-medium text-gray-700 mb-2">Cover Photo</label>
          <div v-if="coverPhotoUrl" class="relative mb-2">
            <img :src="coverPhotoUrl" alt="Cover Preview" class="max-h-48 rounded shadow mx-auto" />
            <button
              @click="removeCoverPhoto"
              class="absolute top-2 right-2 text-gray-500 hover:text-black p-1"
              title="Remove Photo"
              type="button"
            >
              <span style="font-size:20px;">&times;</span>
            </button>
          </div>
          <button
            @click="triggerCoverPhotoUpload"
            class="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md shadow transition"
            type="button"
          >
            <span class="material-icons" style="font-size:20px;">cloud_upload</span>
            <span>Upload Cover Photo</span>
          </button>
          <input
            ref="coverPhotoInput"
            type="file"
            accept="image/*"
            @change="onCoverPhotoChange"
            class="hidden"
          />
        </div>
      </div>
      <!-- Middle Column: Editor -->
      <div class="flex-1 flex flex-col space-y-2" @click="focusEditor">
        <!-- Toolbar: above all subchapters -->
        <div class="z-50 flex gap-1 p-2 bg-white rounded-md transition-all mb-4 w-full items-center border">
          <!-- Group 1: Font family, font color, background color -->
          <div class="toolbar-group">
            <select
              class="border rounded px-2 py-1 mr-2 min-w-[120px]"
              v-model="selectedFont"
              @change="setFontFamily(selectedFont)"
              :style="{ fontFamily: selectedFont }"
            >
              <option v-for="font in fontFamilies" :key="font.value" :value="font.value" :style="{ fontFamily: font.value }">
                {{ font.label }}
              </option>
            </select>
            <!-- Font Size picker -->
            <select
              class="border rounded px-2 py-1 mr-2 min-w-[120px]"
              v-model="selectedFontSize"
              @change="setFontSize(selectedFontSize)"
            >
              <option v-for="size in fontSizes" :key="size.value" :value="size.value">
                {{ size.label }}
              </option>
            </select>
            <!-- Font color picker -->
            <div class="relative group mr-2">
              <ToolbarButton icon="format_color_text" :active="false" />
              <div class="absolute left-0 mt-2 w-48 bg-white border rounded shadow-lg opacity-0 group-hover:opacity-100 group-hover:pointer-events-auto pointer-events-none transition-opacity z-50 p-2 flex flex-wrap gap-1">
                <button v-for="color in colorPalette" :key="color" :style="{ background: color, width: '22px', height: '22px', borderRadius: '3px', border: selectedColor === color ? '2px solid #3b82f6' : '1px solid #ccc' }" @click="setFontColor(color)"></button>
              </div>
            </div>
            <!-- Background color picker -->
            <div class="relative group mr-2">
              <ToolbarButton icon="format_color_fill" :active="false" />
              <div class="absolute left-0 mt-2 w-48 bg-white border rounded shadow-lg opacity-0 group-hover:opacity-100 group-hover:pointer-events-auto pointer-events-none transition-opacity z-50 p-2 flex flex-wrap gap-1">
                <button v-for="color in colorPalette" :key="color" :style="{ background: color, width: '22px', height: '22px', borderRadius: '3px', border: selectedBgColor === color ? '2px solid #3b82f6' : '1px solid #ccc' }" @click="setBgColor(color)"></button>
              </div>
            </div>
          </div>
          <!-- Group 2: Alignment, indent/outdent -->
          <div class="toolbar-group">
            <div class="relative group mr-2">
              <ToolbarButton icon="format_align_center" :active="editor.isActive({ textAlign: 'center' })" />
              <div class="absolute left-0 mt-2 w-32 bg-white border rounded shadow-lg opacity-0 group-hover:opacity-100 group-hover:pointer-events-auto pointer-events-none transition-opacity z-50">
                <button class="flex w-full items-center px-2 py-1 hover:bg-gray-100" @click="setAlign('left')"><span class="material-icons mr-2">format_align_left</span>Left</button>
                <button class="flex w-full items-center px-2 py-1 hover:bg-gray-100" @click="setAlign('center')"><span class="material-icons mr-2">format_align_center</span>Center</button>
                <button class="flex w-full items-center px-2 py-1 hover:bg-gray-100" @click="setAlign('right')"><span class="material-icons mr-2">format_align_right</span>Right</button>
                <button class="flex w-full items-center px-2 py-1 hover:bg-gray-100" @click="setAlign('justify')"><span class="material-icons mr-2">format_align_justify</span>Justify</button>
              </div>
            </div>
            <ToolbarButton icon="format_indent_increase" @click="indent" tooltip="Indent" />
            <ToolbarButton icon="format_indent_decrease" @click="outdent" tooltip="Outdent" />
          </div>
          <!-- Group 3: List, table, blockquote, code -->
          <div class="toolbar-group">
            <ToolbarButton icon="format_list_bulleted" :active="editor.isActive('bulletList')" @click="toggleBulletList" tooltip="Bullet List" />
            <ToolbarButton icon="format_list_numbered" :active="editor.isActive('orderedList')" @click="toggleOrderedList" tooltip="Numbered List" />
            <ToolbarButton icon="check_box" :active="editor.isActive('taskList')" @click="toggleTaskList" tooltip="Task List" />
            <ToolbarButton icon="table_chart" @click="addTable" tooltip="Insert Table" />
            <ToolbarButton icon="format_quote" :active="editor.isActive('blockquote')" @click="toggleBlockquote" tooltip="Blockquote" />
            <ToolbarButton icon="code" :active="editor.isActive('codeBlock')" @click="toggleCodeBlock" tooltip="Code Block" />
          </div>
          <!-- Group 4: Formatting -->
          <div class="toolbar-group">
            <ToolbarButton icon="format_bold" :active="editor.isActive('bold')" @click="toggleBold" tooltip="Bold (Ctrl+B)" />
            <ToolbarButton icon="format_italic" :active="editor.isActive('italic')" @click="toggleItalic" tooltip="Italic (Ctrl+I)" />
            <ToolbarButton icon="format_underlined" :active="editor.isActive('underline')" @click="toggleUnderline" tooltip="Underline (Ctrl+U)" />
            <ToolbarButton icon="format_highlight" :active="editor.isActive('highlight')" @click="toggleHighlight" tooltip="Highlight" />
            <ToolbarButton icon="link" :active="editor.isActive('link')" @click="addLink" tooltip="Insert Link" />
          </div>
          <!-- Group 5: Image, undo/redo -->
          <div class="toolbar-group">
            <ToolbarButton icon="image" @click="triggerImageUpload" tooltip="Upload Image" />
            <input ref="imageInput" type="file" accept="image/*" class="hidden" @change="onImageFileChange" />
            <ToolbarButton icon="undo" @click="undo" tooltip="Undo (Ctrl+Z)" />
            <ToolbarButton icon="redo" @click="redo" tooltip="Redo (Ctrl+Y)" />
            <div class="relative group">
              <ToolbarButton :icon="'language'":tooltip="'Select Language: ' + selectedLanguageName" />
              <div class="absolute left-0 mt-2 w-48 bg-white border rounded shadow-lg opacity-0 group-hover:opacity-100 group-hover:pointer-events-auto pointer-events-none transition-opacity z-50 py-1">
                <div v-for="lang in availableLanguages" 
                  :key="lang.code"
                  class="px-3 py-1 hover:bg-gray-100 cursor-pointer flex items-center"
                  :class="{ 'bg-blue-50': selectedLanguage === lang.code }"
                  @click="changeLanguage(lang.code)"
                >
                  <span class="mr-2">{{ lang.flag }}</span>
                  <span>{{ lang.name }}</span>
                </div>
              </div>
            </div>
            <ToolbarButton icon="spellcheck"  :active="autoGrammarCheck" @click="toggleAutoGrammarCheck" :tooltip="autoGrammarCheck ? 'Auto Grammar Check (ON)' : 'Auto Grammar Check (OFF)'" :class="{ 'bg-blue-100': autoGrammarCheck }"/>
          </div>
        </div>
        <!-- Editable Single-Page Editor -->
        <div class="paged-container flex gap-4">
          <EditorContent :editor="editor" class="paper-editor" />

          <!-- Grammar Check Results -->
          <div v-if="grammarErrors.length" class= "w-full max-w-md ml-14">
            <div class="flex justify-between items-center mb-3">
              <div class="flex items-center">
                <h3 class="font-medium text-gray-700 mr-2">
                  Grammar Suggestions ({{ grammarErrors.length }})
                </h3>
                <span class="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded">
                  {{ selectedLanguageName }}
                </span>
              </div>
              <div>
                <button 
                  @click="clearGrammarMarks" 
                  class="text-sm text-blue-600 hover:text-blue-800 mr-2"
                >
                  Clear All
                </button>
                <button 
                  @click="checkGrammar" 
                  class="text-sm bg-blue-100 text-blue-800 px-2 py-1 rounded hover:bg-blue-200"
                  :disabled="isCheckingGrammar"
                >
                  <span v-if="!isCheckingGrammar">Refresh</span>
                  <span v-else class="flex items-center">
                    <span class="material-icons animate-spin mr-1" style="font-size:16px;">refresh</span>
                    Checking...
                  </span>
                </button>
              </div>
            </div>
            
            <div class="space-y-3 max-h-96 overflow-y-auto pr-2">
              <div 
                v-for="(error, index) in grammarErrors" 
                :key="index" 
                class="p-3 bg-white rounded-lg border hover:shadow transition cursor-pointer group"
                @click="navigateToError(error)"
                :class="{
                  'border-yellow-300': error.category === 'Grammar',
                  'border-blue-300': error.category === 'Style',
                  'border-red-300': error.category === 'Typo',
                }"
              >
                <div class="flex items-start">
                  <span 
                    class="mr-2 mt-1"
                    :class="{
                      'text-yellow-500': error.category === 'Grammar',
                      'text-blue-500': error.category === 'Style',
                      'text-red-500': error.category === 'Typo',
                    }"
                  >
                    •
                  </span>
                  <div class="flex-1">
                    <p class="font-medium text-gray-800">{{ error.message }}</p>
                    <div v-if="error.replacements.length" class="mt-2">
                      <p class="text-xs text-gray-500 mb-1">Suggestions:</p>
                      <div class="flex flex-wrap gap-2">
                        <button
                          v-for="(rep, repIndex) in error.replacements.slice(0, 3)"
                          :key="repIndex"
                          @click.stop="applySuggestion(error, rep)"
                          class="text-xs bg-gray-100 hover:bg-gray-200 px-2 py-1 rounded"
                        >
                          {{ rep }}
                        </button>
                      </div>
                    </div>
                    <p class="text-xs text-gray-500 mt-2">
                      {{ error.context || '' }}
                    </p>
                  </div>
                  <button
                    @click.stop="ignoreError(error)"
                    class="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-gray-600"
                    title="Ignore this error"
                  >
                    <span class="material-icons" style="font-size:18px;">close</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
        <!-- Stats & Save -->
        <div class="flex justify-between items-center mt-2 text-sm text-gray-500">
          <div>
            <span>{{ wordCount }} words</span> | <span>{{ charCount }} chars</span>
          </div>
          <button @click="publishArticle" class="bg-blue-600 text-white px-4 py-2 rounded-md">
            Publish
            <CategorySelector
              v-if="showCategorySelector"
              @close="showCategorySelector = false"
              @submit="submitArticle"
            />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import axios from '../../../../axios.js'

import { ref, computed, onBeforeUnmount, onMounted, nextTick, watch } from 'vue'
import { Editor, EditorContent } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import Highlight from '@tiptap/extension-highlight'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import Table from '@tiptap/extension-table'
import TableRow from '@tiptap/extension-table-row'
import TableCell from '@tiptap/extension-table-cell'
import TableHeader from '@tiptap/extension-table-header'
import Image from '@tiptap/extension-image'
import Link from '@tiptap/extension-link'
import ResizeImage from 'tiptap-extension-resize-image'
import TextAlign from '@tiptap/extension-text-align'
import TextStyle from '@tiptap/extension-text-style'
import FontFamily from '@tiptap/extension-font-family'
import Color from '@tiptap/extension-color'
import { fontFamilies, injectFontStyles, fontSizes, FontSize } from './extensions/fonts.js'
import { ToolbarButton } from './extensions/toolbar-button.js'
import { GrammarExtension } from './extensions/grammar-extension.js'
import { useArticleAutoSave } from './extensions/use-article-autosave.js'
import { useGrammarCheck } from './extensions/use-grammar-checker.js'
import CategorySelector from './category-selector.vue'

export default {
  components: { EditorContent, ToolbarButton, CategorySelector },
  setup() {
    const title = ref('')
    const coverPhoto = ref(null)
    const coverPhotoUrl = ref('')
    const imageInput = ref(null)
    // New refs for modern cover photo upload
    const coverPhotoInput = ref(null)
    const selectedFont = ref('')
    const selectedFontSize = ref('')

    const setFontSize = (size) => {
      selectedFontSize.value = size
      editor.chain().focus().setFontSize(size).run()
    }

    const colorPalette = [
      '#000000', '#434343', '#666666', '#999999', '#b7b7b7', '#cccccc', '#d9d9d9', '#efefef', '#f3f3f3', '#ffffff',
      '#ff0000', '#ff9900', '#ffff00', '#00ff00', '#00ffff', '#4a86e8', '#0000ff', '#9900ff', '#ff00ff', '#e06666',
      '#f6b26b', '#ffd966', '#93c47d', '#76a5af', '#6fa8dc', '#8e7cc3', '#c27ba0', '#f9cb9c', '#ffe599', '#b6d7a8',
      '#a2c4c9', '#9fc5e8', '#b4a7d6', '#d5a6bd', '#cccccc',
    ]

    const selectedColor = ref('')
    const selectedBgColor = ref('')

    // 1. Available languages
    const availableLanguages = [
      { code: 'en-US', name: 'English (US)', flag: '🇺🇸' },
      { code: 'en-GB', name: 'English (UK)', flag: '🇬🇧' },
      { code: 'es', name: 'Spanish', flag: '🇪🇸' },
      { code: 'fr', name: 'French', flag: '🇫🇷' },
    ]

    // 2. Default language getter
    const getDefaultLanguage = () => {
      const savedLang = localStorage.getItem('preferredLanguage')
      return savedLang || navigator.language || 'en-US'
    }

    // 3. Reactive state
    const selectedLanguage = ref(getDefaultLanguage())

    // 4. Computed name
    const selectedLanguageName = computed(() => {
      const lang = availableLanguages.find(l => l.code === selectedLanguage.value)
      return lang ? lang.name : 'Unknown'
    })

    // 5. Language changer
    const changeLanguage = (langCode) => {
      selectedLanguage.value = langCode
      localStorage.setItem('preferredLanguage', langCode)
      if (autoGrammarCheck.value) {
        checkGrammarDebounced()
      }
    }
    
    const autoGrammarCheck = ref(false)

    // Category Selector and Submit
    const showCategorySelector = ref(false)
    const selectedCategories = ref([])

    const publishArticle = () => {
    showCategorySelector.value = true
  }

    // Editor
    const editor = new Editor({
      content: '',
      extensions: [
        StarterKit,
        Underline,
        Highlight.configure({ multicolor: true }),
        GrammarExtension,
        TextStyle,         
        fontSizes,
        FontSize,         
        FontFamily,
        TaskList,
        TaskItem.configure({ nested: true }),
        Table.configure({ resizable: true }),
        TableRow,
        TableHeader,
        TableCell,
        Image,
        ResizeImage,
        Link.configure({ openOnClick: false }),
        TextStyle,
        FontFamily,
        Color,
        TextAlign.configure({ types: ['heading', 'paragraph'] }),
      ],
      editorProps: {
        attributes: {
          class: 'prose max-w-none',
        },
      },
      onUpdate: () => updateCounts(),
    })

    // Grammar Check
    const {
      grammarErrors,
      isCheckingGrammar,
      lastCheckTimestamp,
      clearGrammarMarks,
      checkGrammar,
      checkGrammarDebounced,
      toggleAutoGrammarCheck,
      navigateToError,
      applySuggestion,
      ignoreError
    } = useGrammarCheck(editor, selectedLanguage, autoGrammarCheck)

    // Auto Save
    const { 
      saving, 
      error, 
      loadDraft, 
      clearDraft 
    } = useArticleAutoSave(editor, title)

    function updateCounts() {
      const text = editor.getText()
      // Simple word/char count for the whole doc
      wordCount.value = text.trim() ? text.trim().split(/\s+/).length : 0
      charCount.value = text.length
    }
    const wordCount = ref(0)
    const charCount = ref(0)

    const toggleBold = () => editor.chain().focus().toggleBold().run()
    const toggleItalic = () => editor.chain().focus().toggleItalic().run()
    const toggleUnderline = () => editor.chain().focus().toggleUnderline().run()
    const toggleBulletList = () => editor.chain().focus().toggleBulletList().run()
    const toggleOrderedList = () => editor.chain().focus().toggleOrderedList().run()
    const toggleTaskList = () => editor.chain().focus().toggleTaskList().run()
    const toggleHighlight = () => editor.chain().focus().toggleHighlight().run()
    const addTable = () => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
    const addLink = () => {
      const url = prompt('Enter URL')
      if (url) editor.chain().focus().setLink({ href: url }).run()
    }
    const toggleBlockquote = () => editor.chain().focus().toggleBlockquote().run()
    const toggleCodeBlock = () => editor.chain().focus().toggleCodeBlock().run()
    const undo = () => editor.chain().focus().undo().run()
    const redo = () => editor.chain().focus().redo().run()

    // Load draft saat mount
    onMounted(() => {
      loadDraft()
    })

    const onCoverPhotoChange = (e) => {
      const file = e.target.files[0]
      if (file) {
        coverPhoto.value = file
        coverPhotoUrl.value = URL.createObjectURL(file)
      } else {
        coverPhoto.value = null
        coverPhotoUrl.value = ''
      }
    }
    // Modern upload trigger
    const triggerCoverPhotoUpload = () => {
      coverPhotoInput.value && coverPhotoInput.value.click()
    }
    // Remove cover photo
    const removeCoverPhoto = () => {
      coverPhoto.value = null
      coverPhotoUrl.value = ''
      if (coverPhotoInput.value) coverPhotoInput.value.value = ''
    }

    // Toolbar image upload
    const triggerImageUpload = () => {
      imageInput.value && imageInput.value.click()
    }
    const onImageFileChange = (e) => {
      const file = e.target.files[0]
      if (file) {
        const reader = new FileReader()
        reader.onload = (event) => {
          editor.chain().focus().setImage({ src: event.target.result }).run()
        }
        reader.readAsDataURL(file)
      }
      // Reset input so same file can be uploaded again
      e.target.value = ''
    }

    // Drag and drop image upload
    const onDrop = (e) => {
      e.preventDefault()
      if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return
      const file = e.dataTransfer.files[0]
      if (!file.type.startsWith('image/')) return
      const reader = new FileReader()
      reader.onload = (event) => {
        editor.chain().focus().setImage({ src: event.target.result }).run()
      }
      reader.readAsDataURL(file)
    }

    // Focus editor helper
    const focusEditor = (e) => {
      // Prevent focusing when clicking toolbar, file inputs, or buttons
      if (
        e.target.closest('.z-50') ||
        e.target.tagName === 'INPUT' ||
        e.target.tagName === 'BUTTON' ||
        e.target.closest('input')
      ) return
      if (!editor.isFocused) editor.commands.focus()
    }

    // Alignment functions
    const setAlign = (align) => editor.chain().focus().setTextAlign(align).run()
    // Font family function
    const setFontFamily = (font) => editor.chain().focus().setFontFamily(font).run()

    // Indent/Outdent
    const indent = () => {
      if (editor.isActive('bulletList') || editor.isActive('orderedList')) {
        editor.chain().focus().sinkListItem('listItem').run()
      } else {
        editor.chain().focus().command(({ tr, state }) => {
          tr.insertText('\u00a0\u00a0\u00a0\u00a0')
          return true
        }).run()
      }
    }
    const outdent = () => {
      if (editor.isActive('bulletList') || editor.isActive('orderedList')) {
        editor.chain().focus().liftListItem('listItem').run()
      } else {
        // Remove 4 leading spaces if present
        editor.chain().focus().command(({ tr, state }) => {
          const { from, to } = state.selection
          const text = state.doc.textBetween(from, to)
          if (text.startsWith('    ')) {
            tr.delete(from, from + 4)
          }
          return true
        }).run()
      }
    }
    // Font color
    const setFontColor = (color) => {
      selectedColor.value = color
      editor.chain().focus().setColor(color).run()
    }
    // Background color
    const setBgColor = (color) => {
      selectedBgColor.value = color
      editor.chain().focus().setHighlight({ color }).run()
    }

    // Submit Article
    const submitArticle = async (selected) => {
      selectedCategories.value = selected;
      if (!selected || !Array.isArray(selected) || selected.length === 0) {
        alert('Please select at least one category.');
        return;
      }
      
      const payload = {
        title: title.value,
        content: editor.getHTML(),
        categories: selected.map(cat => cat.id), // send array of IDs
      }
      
      try {
        const response = await axios.post('/api/articles', payload)
        
        // Reset semua state ke kondisi awal
        resetEditorToInitialState()
        
        alert('Article published!')
        showCategorySelector.value = false // Tutup modal category selector
      } catch (e) {
        alert('Failed to publish: ' + (e.response?.data?.message || e.message))
      }
    }

    const resetEditorToInitialState = () => {
      // 1. Reset konten editor
      editor.commands.setContent('')
      
      // 2. Reset judul
      title.value = ''
      
      // 3. Reset cover photo
      coverPhoto.value = null
      coverPhotoUrl.value = ''
      if (coverPhotoInput.value) coverPhotoInput.value.value = ''
      
      // 4. Reset grammar check
      grammarErrors.value = []
      clearGrammarMarks()
      
      // 5. Reset counts
      wordCount.value = 0
      charCount.value = 0
      
      // 6. Hapus draft dari IndexedDB
      clearDraft()
      
      // 7. Reset font styling ke default
      selectedFont.value = ''
      selectedFontSize.value = ''
      selectedColor.value = ''
      selectedBgColor.value = ''
      
      // 8. Focus kembali ke editor
      nextTick(() => editor.commands.focus())
    }

    // Attach drop event after mount
    onMounted(() => {
      // Inject font styles for custom fonts
      injectFontStyles()
      // Always focus editor on mount
      nextTick(() => editor.commands.focus())
      const interval = setInterval(() => {
        const editorEl = document.querySelector('.ProseMirror')
        if (editorEl) {
          editorEl.addEventListener('drop', onDrop)
          editorEl.addEventListener('dragover', e => e.preventDefault())
          clearInterval(interval)
        }
      }, 100)
    })
    onBeforeUnmount(() => {
      editor.destroy()
      // Remove drop event
      const editorEl = document.querySelector('.ProseMirror')
      if (editorEl) {
        editorEl.removeEventListener('drop', onDrop)
        editorEl.removeEventListener('dragover', e => e.preventDefault())
      }
    })

    watch(() => editor.getHTML(), () => {
      updateCounts()
    })

    // 6. Setup watchers Simpan preferensi bahasa saat berubah
    watch(selectedLanguage, (newLang) => {
      localStorage.setItem('preferredLanguage', newLang)
      if (autoGrammarCheck.value && editor.getText().trim()) {
        checkGrammarDebounced()
      }
    })

    // Inisialisasi pertama kali
    onMounted(() => {
      // Load preferensi dari local storage
      const savedLang = localStorage.getItem('preferredLanguage')
      if (savedLang && availableLanguages.some(lang => lang.code === savedLang)) {
        selectedLanguage.value = savedLang
      }
      
      // Juga cek grammar jika ada text saat mount
      if (autoGrammarCheck.value && editor.getText().trim()) {
        checkGrammarDebounced()
      }
    })


    return {
      editor,         
      title,         
      // Cover photo related functions
      coverPhoto,       
      coverPhotoUrl,    
      onCoverPhotoChange,
      coverPhotoInput,
      triggerCoverPhotoUpload,
      removeCoverPhoto,
      // Image handling functions
      imageInput,
      triggerImageUpload,
      onImageFileChange,
      // Text formatting functions
      toggleBold,
      toggleItalic,
      toggleUnderline,
      toggleHighlight,
      setFontColor,
      setBgColor,
      colorPalette,
      selectedColor,
      selectedBgColor,
      // List formatting functions
      toggleBulletList,
      toggleOrderedList,
      toggleTaskList,
      // Block formatting functions
      toggleBlockquote,
      toggleCodeBlock,
      addTable,
      addLink,
      indent,
      outdent,
      // Font styling functions
      selectedFont,
      fontSizes,
      selectedFontSize,
      setFontSize,
      setFontFamily,
      fontFamilies,
      setAlign,
      // Editor history functions
      undo,
      redo,
      // Language and grammar functions
      availableLanguages,
      selectedLanguage,
      selectedLanguageName,
      changeLanguage,
      grammarErrors,
      isCheckingGrammar,
      lastCheckTimestamp,
      checkGrammarDebounced,
      checkGrammar,
      clearGrammarMarks,
      applySuggestion,
      ignoreError,
      navigateToError,
      autoGrammarCheck,
      toggleAutoGrammarCheck,
      // Document statistics
      wordCount,
      charCount,
      // Save/load functions
      focusEditor,
      saving,
      error,
      loadDraft,
      clearDraft,
      // Category Selector and Submit
      showCategorySelector,
      selectedCategories,
      publishArticle,
      submitArticle,
    }
  },
}
</script>

<style>
@import url('https://fonts.googleapis.com/icon?family=Material+Icons');
@import './style/write.css';


</style>
