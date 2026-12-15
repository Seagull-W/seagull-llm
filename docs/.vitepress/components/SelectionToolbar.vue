<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import ReaderIcon from './ReaderIcon.vue'
import HighlightColorPicker from './HighlightColorPicker.vue'
const props = defineProps<{ point?: { x: number; y: number; bottom: number }; pdf: boolean; imageOnly:boolean; highlightColor?:string }>()
const emit = defineEmits<{ highlight: []; color: [value: string | undefined]; comment: []; copy: []; favorite: []; bookmark: []; dismiss: [] }>()
const root = ref<HTMLElement>(), more = ref(false), width = ref(268), height = ref(38)
const view = ref({ left:0, top:0, width:0, height:0, avoid:0 })
const picking = ref(false), trigger = ref<HTMLButtonElement>(), picker = ref<InstanceType<typeof HighlightColorPicker>>()
const pickerId = useId()
const docked = ref(false)
async function toggleColor() {
  more.value = false
  picking.value = !picking.value
  await nextTick()
  if (picking.value) picker.value?.focusChoice()
  else trigger.value?.focus({ preventScroll: true })
}
let observer: ResizeObserver
const viewportEvents = new AbortController()
function measureViewport() {
  const viewport = window.visualViewport
  const left = viewport?.offsetLeft ?? 0, top = viewport?.offsetTop ?? 0
  const width = viewport?.width ?? innerWidth, height = viewport?.height ?? innerHeight
  // Sit above an open bottom sheet instead of covering its list.
  const sheet = document.querySelector('.annotation-notebook.notebook-open > .notebook-panel')?.getBoundingClientRect()
  const avoid = sheet && sheet.width >= width - 2 && sheet.top > top ? Math.max(0, top + height - sheet.top) : 0
  view.value = { left, top, width, height, avoid }
}
const style = computed(() => {
  const { left, top, width:vw, height:vh, avoid } = view.value
  if (!vw || !vh) return { display:'none' }
  if (docked.value) {
    const inset = Math.max(0, document.documentElement.clientHeight - top - vh) + avoid
    return {
      left: (left + vw / 2) + 'px',
      bottom: avoid ? (inset + 8) + 'px' : `calc(${inset}px + max(8px, env(safe-area-inset-bottom)))`,
      width: Math.min(400, vw - 16) + 'px'
    }
  }
  if (!props.point) return { display:'none' }
  const w = Math.min(width.value, vw-12), h = Math.min(height.value, vh-12)
  const x = Math.max(left+6, Math.min(left+vw-w-6, props.point.x-w/2))
  const above = props.point.y-h-8
  const y = Math.max(top+6, Math.min(top+vh-h-6, above >= top+6 ? above : props.point.bottom+8))
  return { left:x+'px', top:y+'px', maxWidth:vw-12+'px', maxHeight:vh-12+'px' }
})
onMounted(() => {
  const options = { signal:viewportEvents.signal }
  const media = matchMedia('(pointer: coarse), (max-width: 767px)')
  const updateMode = () => { docked.value = media.matches; measureViewport() }
  updateMode()
  media.addEventListener('change', updateMode, options)
  const viewport = window.visualViewport || window
  viewport.addEventListener('resize',measureViewport,options)
  window.visualViewport?.addEventListener('scroll',measureViewport,options)
  observer = new ResizeObserver(() => {
    const r = root.value!.getBoundingClientRect(); width.value=r.width; height.value=r.height
  })
  observer.observe(root.value!)
})
onBeforeUnmount(() => { viewportEvents.abort(); observer?.disconnect() })
</script>
<template>
  <div ref="root" class="selection-actions" :class="{ 'selection-docked': docked }" role="toolbar" aria-label="选文操作" :style="style" @mousedown.prevent>
    <div class="selection-row">
      <button title="高亮" @click="emit('highlight')"><ReaderIcon name="mark" />高亮</button>
      <button ref="trigger" type="button" class="selection-color-trigger" aria-label="高亮颜色" title="高亮颜色"
        :aria-expanded="picking" :aria-controls="pickerId" @click="toggleColor">
        <i aria-hidden="true" :style="{backgroundColor: highlightColor}"></i><span aria-hidden="true">⌄</span>
      </button>
      <button title="添加批注" aria-keyshortcuts="Enter" @click="emit('comment')"><ReaderIcon name="comment" />批注<kbd v-if="!docked" aria-hidden="true">↵</kbd></button>
      <button :aria-label="imageOnly?'复制图像':'复制选文'" :title="imageOnly?'复制图像':'复制选文'" @click="emit('copy')"><ReaderIcon name="copy" /><span v-if="docked">复制</span></button>
      <button aria-label="收藏选文" title="收藏" @click="emit('favorite')"><ReaderIcon name="star" /><span v-if="docked">收藏</span></button>
      <button aria-label="更多选文操作" title="更多操作" :aria-expanded="more" @click="picking=false;more=!more"><ReaderIcon name="more" /><span v-if="docked">更多</span></button>
    </div>
    <HighlightColorPicker v-if="picking" :id="pickerId" ref="picker" :color="highlightColor" :compact="docked" @color="emit('color',$event)" @close="toggleColor" />
    <div v-if="more" class="selection-more">
      <button v-if="pdf" @click="emit('bookmark')"><ReaderIcon name="bookmark" />为选文位置加书签</button>
      <button @click="emit('dismiss')">取消选区</button>
    </div>
  </div>
</template>
<style scoped>
.selection-actions {
  box-sizing:border-box; width:max-content; overflow:auto; padding:5px;
  background:var(--ui-dialog-glass); background-image:var(--ui-aero-sheen);
  -webkit-backdrop-filter:var(--ui-aero-dialog-blur); backdrop-filter:var(--ui-aero-dialog-blur);
  color:var(--vp-c-text-1); border:1px solid var(--ui-edge);
  border-radius:var(--ui-radius-panel); box-shadow:var(--ui-sheen), var(--ui-shadow);
  user-select:none; -webkit-user-select:none;
}
.selection-row { flex-wrap:wrap; gap:2px; }
.selection-row button { min-height:34px; border-radius:var(--ui-radius-sm); }
.selection-row kbd { padding:2px 5px; border:1px solid var(--ui-edge); border-radius:var(--ui-radius-sm); }
.selection-row button:is(:hover,[aria-expanded=true]) { background:var(--ui-control-hover); color:var(--vp-c-brand-1); }
.selection-row .selection-color-trigger { gap:3px; min-width:28px; padding-inline:4px; }
.selection-color-trigger i {
  width:13px; height:13px; border:1.5px solid color-mix(in srgb, var(--nw-text) 28%, transparent);
  border-radius:50%; background:var(--nw-accent);
  box-shadow:inset 0 1px 1px rgb(255 255 255 / .45);
}
.selection-actions .highlight-color-picker { width:280px; max-width:100%; }
.selection-docked {
  display:flex; flex-direction:column-reverse; overflow:visible;
  transform:translateX(-50%); padding:6px 8px;
  border-radius:calc(var(--ui-radius-panel) + 2px);
  animation:selection-arrive 240ms var(--ui-ease-spring);
}
.selection-docked .selection-row { display:grid; grid-template-columns:1fr 42px repeat(4,1fr); gap:2px; }
.selection-docked .selection-row button {
  flex-direction:column; justify-content:center; align-items:center; min-width:0;
  height:48px; padding:3px 2px; gap:3px; font-size:11px; line-height:1.1; border-radius:var(--ui-radius);
}
.selection-docked .selection-row .selection-color-trigger { flex-direction:row; }
.selection-docked .selection-color-trigger i { width:17px; height:17px; }
.selection-docked :is(.highlight-color-picker,.selection-more) {
  width:100%; margin:0 0 6px; padding:4px 2px 8px; border:0; border-bottom:1px solid color-mix(in srgb, var(--ui-edge) 72%, transparent);
}
.selection-docked .selection-more { display:flex; justify-content:space-around; }
.selection-docked .selection-more button { min-height:40px; }
@keyframes selection-arrive {
  from { opacity:0; transform:translate(-50%, 14px) scale(.95); }
}
@media (prefers-reduced-motion:reduce) { .selection-docked { animation:none; } }
</style>
