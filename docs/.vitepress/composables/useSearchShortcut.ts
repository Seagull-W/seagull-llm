import { onMounted, ref } from 'vue'

export function useSearchShortcut() {
  const label = ref('Ctrl K')
  onMounted(() => {
    if (/Mac|iPhone|iPad|iPod/i.test(navigator.platform)) label.value = '⌘ K'
  })
  return label
}
