import { Mark } from '@tiptap/core'
import TextStyle from '@tiptap/extension-text-style'

export const fontFamilies = [
  { label: 'Default', value: '' },
  { label: 'Arial', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'Times New Roman', value: 'Times New Roman, Times, serif' },
  { label: 'Courier New', value: 'Courier New, Courier, monospace' },
  { label: 'Verdana', value: 'Verdana, Geneva, sans-serif' },
  { label: 'Trebuchet MS', value: 'Trebuchet MS, Helvetica, sans-serif' },
  { label: 'Comic Sans MS', value: 'Comic Sans MS, cursive, sans-serif' },
  { label: 'Impact', value: 'Impact, Charcoal, sans-serif' },
  { label: 'Lucida Console', value: 'Lucida Console, Monaco, monospace' },
  { label: 'Tahoma', value: 'Tahoma, Geneva, sans-serif' },
  { label: 'Palatino', value: 'Palatino Linotype, Book Antiqua, Palatino, serif' },
  { label: 'Garamond', value: 'Garamond, serif' },
  { label: 'Brush Script MT', value: 'Brush Script MT, cursive' },
]

export const fontSizes = Array.from({ length: 100 }, (_, i) => {
  const size = i + 1
  return { label: size.toString(), value: `${size}pt` }
})


// Helper to inject font CSS (optional, for custom fonts)
export function injectFontStyles() {
  // Example: inject Google Fonts if needed
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = 'https://fonts.googleapis.com/css?family=Roboto|Open+Sans|Lato|Montserrat|Oswald|Raleway|Merriweather|Source+Code+Pro|Fira+Mono&display=swap'
  document.head.appendChild(link)
} 

export const FontSize = TextStyle.extend({
  name: 'fontSize',

  addOptions() {
    return {
      ...this.parent?.(),
      types: ['textStyle'], // ini harus 'textStyle' supaya bisa diapply ke teks biasa
    }
  },

  addAttributes() {
    return {
      fontSize: {
        default: null,
        parseHTML: element => element.style.fontSize || null,
        renderHTML: attributes => {
          if (!attributes.fontSize) {
            return {}
          }
          return { style: `font-size: ${attributes.fontSize}` }
        },
      },
    }
  },

  addCommands() {
    return {
      setFontSize:
        size =>
        ({ chain }) => {
          return chain()
            .setMark(this.name, { fontSize: size })
            .run()
        },
      unsetFontSize:
        () =>
        ({ chain }) => {
          return chain()
            .unsetMark(this.name)
            .run()
        },
    }
  },

  addKeyboardShortcuts() {
    return {
      // contoh shortcut hapus font size dengan ESC
      Escape: () => this.editor.commands.unsetFontSize(),
    }
  },
})