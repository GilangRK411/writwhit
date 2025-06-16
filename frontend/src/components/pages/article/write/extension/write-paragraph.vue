<template>
  <div class="relative">
    <!-- TipTap Editor with underline -->
    <div class="border-b border-gray-200 pb-4 mb-4">
      <editor-content :editor="editor" class="prose max-w-none focus:outline-none" />
    </div>
    
    <!-- Delete Button -->
    <button
      @click="$emit('delete')"
      class="absolute -left-8 top-0 opacity-0 group-hover:opacity-100 transition p-1 text-gray-400 hover:text-gray-600"
      title="Delete block"
    >
      <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
        <path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd" />
      </svg>
    </button>
  </div>
</template>

<!-- The rest of the ParagraphEditor component remains the same -->
  
  <script>
  import { Editor, EditorContent } from '@tiptap/vue-3';
  import StarterKit from '@tiptap/starter-kit';
  import { watch } from 'vue';
  
  export default {
    components: {
      EditorContent,
    },
    props: {
      modelValue: {
        type: Object,
        required: true,
      },
    },
    emits: ['update:modelValue', 'delete'],
    setup(props, { emit }) {
      const editor = new Editor({
        content: props.modelValue.text || '',
        extensions: [
          StarterKit,
        ],
        onUpdate: () => {
          emit('update:modelValue', {
            ...props.modelValue,
            text: editor.getHTML(),
          });
        },
      });
  
      // Watch for external changes to modelValue
      watch(() => props.modelValue.text, (newValue) => {
        const isSame = editor.getHTML() === newValue;
        if (!isSame) {
          editor.commands.setContent(newValue || '', false);
        }
      });
  
      return { editor };
    },
    beforeUnmount() {
      this.editor?.destroy();
    },
  };
  </script>