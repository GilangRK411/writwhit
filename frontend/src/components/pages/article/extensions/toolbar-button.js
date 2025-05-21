// ToolbarButton.ts
import { defineComponent, h } from 'vue'

export const ToolbarButton = defineComponent({
  name: 'ToolbarButton',
  props: {
    icon: { type: String, required: true },
    active: { type: Boolean, default: false },
    tooltip: { type: String, default: '' },
  },
  emits: ['click'],
  setup(props, { emit }) {
    return () =>
      h(
        'button',
        {
          class: [
            'material-icons',
            'p-2 rounded transition',
            props.active ? 'bg-blue-100 text-blue-700' : 'hover:bg-gray-200',
          ],
          style: { fontSize: '20px' },
          title: props.tooltip,
          onClick: (e) => emit('click', e),
          type: 'button',
          'aria-pressed': props.active,
        },
        props.icon
      )
  },
})
