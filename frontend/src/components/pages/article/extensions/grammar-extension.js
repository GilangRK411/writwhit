// GrammarExtension.ts
import { Extension } from '@tiptap/core'

export const GrammarExtension = Extension.create({
  name: 'grammarChecker',
  
  addCommands() {
    return {
      highlightGrammarErrors: (errors) => ({ tr, dispatch }) => {
        if (!dispatch) return true

        const schema = tr.doc.type.schema
        const highlightMark = schema.marks.highlight

        if (!highlightMark) return true

        tr.removeMark(0, tr.doc.content.size, highlightMark)

        errors.forEach(({ from, to, message, ruleId }) => {
          if (from < 0 || to > tr.doc.content.size || from >= to) return

          tr.addMark(
            from,
            to,
            highlightMark.create({
              color: '#fef3c7',
              class: 'grammar-error',
              'data-grammar-message': message,
              'data-rule-id': ruleId,
            })
          )
        })

        dispatch(tr)
        return true
      },
    }
  },
})
