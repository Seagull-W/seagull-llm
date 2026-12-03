<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useData } from 'vitepress'
import InterfaceIcon from './InterfaceIcon.vue'
import StyleSwitcher from './StyleSwitcher.vue'
import WindowLight from './WindowLight.vue'
import GraceTransitionLight from './GraceTransitionLight.vue'
import { useVisualStyle } from '../theme/visual-styles'
import { useHomeModeControls } from '../theme/immersive-home'
import { cancelPicturePreview, changeAppearance, previewAppearancePicture, warmAppearancePicture } from '../theme/appearance-motion'
import '../theme/styles/appearance-motion.css'
const { isDark, frontmatter } = useData()
const mounted = ref(false)
// Keep SSR and initial client hydration identical when the saved theme is dark.
const dark = computed(() => mounted.value && isDark.value)
const style = useVisualStyle()
const homeMode = useHomeModeControls()
const isHome = computed(() => frontmatter.value.layout === 'home')

onMounted(() => { mounted.value = true })

function toggleDaylight() {
  warmAppearancePicture(style.value, !isDark.value)
  changeAppearance(style.value.iconSet, () => { isDark.value = !isDark.value }, isDark.value ? 'blessing' : 'moonlight')
}
function toggleImmersiveHome() {
  if (!homeMode) return
  changeAppearance(
    style.value.iconSet,
    () => homeMode.toggleMode(),
    isDark.value ? 'moonlight' : 'blessing',
  )
}
function openGraph() {
  window.dispatchEvent(new Event('seagull-graph'))
}
</script>

<template>
  <div class="seagull-nav-actions"><slot />
    <button
      v-if="isHome && homeMode"
      class="stage-toggle"
      type="button"
      :aria-pressed="homeMode.mode.value === 'immersive'"
      :title="homeMode.mode.value === 'immersive' ? '切换到标准内容首页' : '切换到全画幅动态首页'"
      :aria-label="homeMode.mode.value === 'immersive' ? '切换到标准内容首页' : '切换到全画幅动态首页'"
      @click="toggleImmersiveHome"
    >
      <InterfaceIcon name="stage" /><span class="action-label">全画幅</span>
    </button>
    <button class="graph-toggle" type="button" aria-haspopup="dialog" title="全屏知识星图 (Ctrl+Shift+G)" aria-label="打开全屏知识星图" @click="openGraph">
      <InterfaceIcon name="graph" /><span class="action-label">星图</span>
    </button>
    <StyleSwitcher />
    <ClientOnly><Teleport to="body"><GraceTransitionLight v-if="style.iconSet === 'grace'" /></Teleport></ClientOnly>
    <button class="theme-toggle" type="button" :aria-pressed="dark" :title="dark ? '切换到浅色模式' : '切换到深色模式'" :aria-label="dark ? '切换到浅色模式' : '切换到深色模式'"
      @pointerenter="previewAppearancePicture(style, !isDark)" @pointerleave="cancelPicturePreview"
      @focus="previewAppearancePicture(style, !isDark)" @blur="cancelPicturePreview" @click="toggleDaylight">
      <WindowLight v-if="style.iconSet === 'cinema'" :night="dark" /><InterfaceIcon v-else :name="dark ? 'moon' : 'sun'" /><span class="action-label">主题</span>
    </button>
  </div>
</template>

<style scoped>
.seagull-nav-actions { display: flex; align-items: center; flex: none; gap: 8px; padding-left: 10px; }
button, a { display: flex; align-items: center; justify-content: center; gap: 5px; min-height: 40px; padding: 0 8px; border: 0; border-radius: 6px; color: var(--vp-c-text-1); font-size: 13px; white-space: nowrap; }
button:hover, a:hover { border-color: var(--vp-c-brand-1); color: var(--vp-c-brand-1); }
button:focus-visible, a:focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 2px; }
@media (max-width: 639px) { .action-label { display: none; } .seagull-nav-actions { gap: 2px; padding-left: 0; } }
</style>
