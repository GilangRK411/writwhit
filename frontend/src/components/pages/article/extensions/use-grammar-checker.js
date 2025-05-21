import { ref } from 'vue'
import { debounce } from 'lodash' // asumsi kamu pakai lodash, kalau tidak sesuaikan

export function useGrammarCheck(editor, selectedLanguage, autoGrammarCheck) {
  const grammarErrors = ref([])
  const isCheckingGrammar = ref(false)
  const lastCheckTimestamp = ref(0)

  const clearGrammarMarks = () => {
    if (editor && editor.commands) {
      editor.commands.highlightGrammarErrors([])
    }
    grammarErrors.value = []
    lastCheckTimestamp.value = Date.now()
  }

  const checkGrammar = async () => {
    try {
      isCheckingGrammar.value = true
      const text = editor.getText()
      if (!text.trim()) {
        clearGrammarMarks()
        return
      }
      const response = await fetch('https://api.languagetoolplus.com/v2/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          text: text,
          language: selectedLanguage.value,
          enabledOnly: 'false',
        }),
      })
      if (!response.ok) throw new Error('Grammar check failed')
      const data = await response.json()

      grammarErrors.value = data.matches.map(match => ({
        from: match.offset,
        to: match.offset + match.length,
        message: match.message,
        replacements: match.replacements?.map(r => r.value) || [],
        ruleId: match.rule?.id,
        category: match.rule?.category?.name || 'Other',
        context: match.context?.text || '',
        sentence: match.sentence || ''
      }))
      editor.commands.highlightGrammarErrors(grammarErrors.value)
    } catch (error) {
      console.error('Grammar check error:', error)
      grammarErrors.value = [{
        from: 0,
        to: 0,
        message: `Failed to check grammar: ${error.message}`,
        replacements: [],
        ruleId: 'connection-error',
        category: 'Connection'
      }]
    } finally {
      isCheckingGrammar.value = false
    }
  }

  const checkGrammarDebounced = debounce(checkGrammar, 2000, { trailing: true })

  const toggleAutoGrammarCheck = () => {
    autoGrammarCheck.value = !autoGrammarCheck.value
    if (autoGrammarCheck.value) {
      checkGrammarDebounced()
    } else {
      clearGrammarMarks()
    }
  }

  const navigateToError = (error) => {
    editor.commands.focus()
    editor.commands.setTextSelection({ from: error.from, to: error.to })
    const element = document.querySelector(`[data-rule-id="${error.ruleId}"]`)
    element?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const applySuggestion = (error, replacement) => {
    editor.commands.focus()
    editor.commands.setTextSelection({ from: error.from, to: error.to })
    editor.commands.insertContent(replacement)
    grammarErrors.value = grammarErrors.value.filter(e => e !== error)
  }

  const ignoreError = (error) => {
    grammarErrors.value = grammarErrors.value.filter(e => e !== error)
  }

  return {
    grammarErrors,
    isCheckingGrammar,
    lastCheckTimestamp,
    clearGrammarMarks,
    checkGrammar,
    checkGrammarDebounced,
    toggleAutoGrammarCheck,
    navigateToError,
    applySuggestion,
    ignoreError,
  }
}
