<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { isHighlightColor } from './annotations'

const props = defineProps<{ color?: string; compact?: boolean }>()
const emit = defineEmits<{ color: [value: string | undefined]; close: [] }>()
const choices = [
  { label: '主题默认', value: undefined },
  { label: '柠檬黄', value: '#f4cc52' },
  { label: '薄荷绿', value: '#77c99d' },
  { label: '天空蓝', value: '#74b9e8' },
  { label: '玫瑰粉', value: '#ed94ae' },
  { label: '紫藤', value: '#b39add' }
]
const root = ref<HTMLElement>()
const hex = ref(props.color || '')
const custom = computed(() => hex.value.trim())
watch(() => props.color, value => { hex.value = value || '' })
function apply(value: string) {
  if (isHighlightColor(value)) emit('color', value.toLowerCase())
}
function focusChoice() {
  const chosen = root.value?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')
  const control = chosen ?? root.value?.querySelector('button')
  control?.focus({ preventScroll: true })
}
defineExpose({ focusChoice })
</script>
<template>
  <div ref="root" class="highlight-color-picker" :class="{ 'is-compact': compact }" role="group" aria-label="选择高亮颜色" @keydown.esc.stop.prevent="emit('close')">
    <div class="color-presets">
      <button v-for="choice in choices" :key="choice.label" type="button" :aria-label="choice.label" :title="choice.label" :aria-pressed="color?.toLowerCase() === choice.value"
        @click="emit('color', choice.value)">
        <i aria-hidden="true" :style="{ backgroundColor: choice.value }"></i><span v-if="!compact">{{ choice.label }}</span>
      </button>
    </div>
    <div v-if="!compact" class="color-custom">
      <label>自选色<input type="color" aria-label="自选高亮颜色" :value="color || '#f4cc52'" @pointerdown.stop @mousedown.stop
        @change="apply(($event.target as HTMLInputElement).value)" /></label>
      <label>HEX<input v-model="hex" type="text" aria-label="高亮颜色 HEX" placeholder="#RRGGBB" maxlength="7"
        autocomplete="off" spellcheck="false" :aria-invalid="!!custom && !isHighlightColor(custom)"
        @pointerdown.stop @mousedown.stop @keydown.enter.stop.prevent="apply(custom)" /></label>
      <button type="button" :disabled="!isHighlightColor(custom)" @click="apply(custom)">应用</button>
    </div>
  </div>
</template>
<style scoped>
.highlight-color-picker { display:grid; gap:6px; min-width:0; padding-block:6px; border-block-start:1px solid var(--nw-line); }
.color-presets { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(74px,100%),1fr)); gap:3px; }
.color-presets button,.color-custom button { min-height:30px; padding:3px 5px; font-size:12px; }
.color-presets button { justify-content:flex-start; white-space:nowrap; }
.color-presets button[aria-pressed='true'] { background:var(--nw-soft); outline:1px solid var(--nw-accent); outline-offset:-1px; }
.color-presets i { flex:none; width:12px; height:12px; border:1px solid color-mix(in srgb,var(--vp-c-text-1) 24%,transparent); border-radius:50%; background:var(--nw-accent); box-shadow:inset 0 1px 1px rgb(255 255 255 / .45); }
.color-custom,.color-custom label { display:flex; align-items:center; gap:4px; }
.color-custom { flex-wrap:wrap; gap:4px 8px; }
.color-custom label { color:var(--nw-muted); font-size:12px; }
.color-custom input { appearance:none; box-sizing:border-box; min-height:30px; border:1px solid var(--ui-edge); border-radius:var(--ui-radius-sm); color:var(--vp-c-text-1); background:var(--ui-control-bg); }
.color-custom input[type='color'] { width:32px; padding:4px; cursor:pointer; }
.color-custom input::-webkit-color-swatch-wrapper { padding:0; }
.color-custom input::-webkit-color-swatch { border:0; border-radius:var(--ui-radius-sm); }
.color-custom input::-moz-color-swatch { border:0; border-radius:var(--ui-radius-sm); }
.color-custom input[type='text'] { width:9ch; padding:2px 4px; font:12px/1.4 monospace; }
.color-custom button:disabled { opacity:.55; cursor:default; }
.highlight-color-picker.is-compact { padding-block:4px; }
.highlight-color-picker.is-compact .color-presets { display:flex; align-items:center; justify-content:space-evenly; gap:4px; }
.highlight-color-picker.is-compact .color-presets button { width:40px; height:40px; min-height:40px; padding:0; justify-content:center; border-radius:50%; }
.highlight-color-picker.is-compact .color-presets i {
  width:24px; height:24px; border:2px solid rgb(255 255 255 / .55);
  box-shadow:inset 0 2px 4px rgb(255 255 255 / .45), 0 2px 6px rgb(0 0 0 / .16);
}
.highlight-color-picker.is-compact .color-presets button[aria-pressed='true'] { outline:none; background:transparent; }
.highlight-color-picker.is-compact .color-presets button[aria-pressed='true'] i { outline:2px solid var(--vp-c-brand-1); outline-offset:3px; }
@media (prefers-reduced-motion: no-preference) {
  .highlight-color-picker.is-compact { animation: ink-pearls-in 220ms var(--ui-ease-spring); }
  .highlight-color-picker.is-compact .color-presets button { transition: transform 180ms var(--ui-ease-spring); }
  .highlight-color-picker.is-compact .color-presets button:active { transform: scale(.86); }
}
@keyframes ink-pearls-in {
  from { opacity:0; transform:translateY(6px) scale(.94); }
}
@media (pointer:coarse), (max-width:767px) {
  .color-custom,.color-presets button span { display:none; }
  .color-presets { grid-template-columns:repeat(6,minmax(0,1fr)); gap:0; }
  .color-presets button { min-height:44px; justify-content:center; padding:0; }
  .color-presets i { width:22px; height:22px; border:1.5px solid rgb(255 255 255 / .45); box-shadow:inset 0 1px 3px rgb(255 255 255 / .4), 0 1px 4px rgb(0 0 0 / .14); }
  .color-presets button[aria-pressed='true'] { outline:none; background:transparent; }
  .color-presets button[aria-pressed='true'] i { outline:2px solid var(--vp-c-brand-1); outline-offset:3px; }
}
</style>
