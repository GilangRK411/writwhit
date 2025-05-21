import { Editor } from '@tiptap/vue-3'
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
import { GrammarExtension } from './grammar-extension' // Akan kita buat terpisah

/**
 * Membuat instance editor Tiptap dengan konfigurasi standar
 * @param {string} content - Konten awal editor (opsional)
 * @returns {Editor} Instance Tiptap Editor
 */
export const createEditor = (content = '') => {
  return new Editor({
    content,
    extensions: [
      StarterKit,
      Underline,
      Highlight.configure({ multicolor: true }),
      GrammarExtension,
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
        class: 'prose max-w-none focus:outline-none',
      },
    },
  })
}