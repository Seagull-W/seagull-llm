<script setup lang="ts">
import DefaultTheme from 'vitepress/theme'
import { defineAsyncComponent, computed, nextTick, onMounted, onUnmounted, provide, ref, watch } from 'vue'
import { useData, withBase } from 'vitepress'
import ReaderNavigation from '../components/ReaderNavigation.vue'
import HomeHero from '../components/HomeHero.vue'
import ReadingProgress from '../components/ReadingProgress.vue'
import NavActions from '../components/NavActions.vue'
import SearchDialog from '../components/SearchDialog.vue'
import ArticleContext from '../components/ArticleContext.vue'
import RelatedReading from '../components/RelatedReading.vue'
import ReadingMedia from '../components/ReadingMedia.vue'
import GraceReadingPortrait from '../components/GraceReadingPortrait.vue'
import MonsterReadingPortrait from '../components/MonsterReadingPortrait.vue'
import PixelThemeFilter from '../components/PixelThemeFilter.vue'
import ReaderIcon from '../components/ReaderIcon.vue'
import { supportsHtmlNotebook, usesAcademicReading, usesPaperNotebook } from './reading-design'
import { sectionFor } from '../content-catalog'
import { createVisualStyleControls, gracePortraitMedia, heroImageFor, heroMobileMedia, visualStyles, visualStyleKey, visualStyleControlsKey } from './visual-styles'
import { createHomeModeControls, homeModeControlsKey } from './immersive-home'
import { pigmentFor } from './pigment'
import { applyRenderCapabilityAttribute } from './render-capability'
import './styles/route-arrival.css'
import { showPageArrival } from './page-arrival'
const HtmlNotebook = defineAsyncComponent(() => import('../components/HtmlNotebook.vue'))
const MathTexCopy = defineAsyncComponent(() => import('../components/MathTexCopy.vue'))
const KnowledgeGraphModal = defineAsyncComponent(() => import('../components/KnowledgeGraphModal.vue'))
const ImmersiveHomeStage = defineAsyncComponent(() => import('../components/ImmersiveHomeStage.vue'))
const styleControls = createVisualStyleControls()
const homeModeControls = createHomeModeControls()
const visualStyle = computed(() => visualStyles[styleControls.selected.value])
provide(visualStyleKey, visualStyle)
provide(visualStyleControlsKey, styleControls)
provide(homeModeControlsKey, homeModeControls)
const { Layout } = DefaultTheme
const { frontmatter, page, isDark } = useData()
const immersiveHome = computed(() => frontmatter.value.layout === 'home' && homeModeControls.mode.value === 'immersive')
const pixelHome = computed(() => frontmatter.value.layout === 'home' && !immersiveHome.value && visualStyle.value.iconSet === 'pixel')
let stopHomeOpening: (() => void) | undefined
onMounted(() => {
  applyRenderCapabilityAttribute()
  // A direct visit to the home page gives this tab one opening shot. Wait for
  // the saved artwork to replace the server default without delaying the page.
  if (frontmatter.value.layout === 'home' && !location.hash && !window.scrollY) {
    let seen = false
    try {
      seen = sessionStorage.getItem('seagull-home-opening') === 'seen'
      sessionStorage.setItem('seagull-home-opening', 'seen')
    } catch { /* Still usable when tab storage is unavailable. */ }
    if (!seen) nextTick(() => {
      if (frontmatter.value.layout === 'home' && !window.scrollY) stopHomeOpening = showPageArrival(styleControls.selected.value)
    })
  }
  watch(() => page.value.relativePath, (_page, _previous, onCleanup) => {
    stopHomeOpening?.()
    stopHomeOpening = undefined
    const stop = showPageArrival(styleControls.selected.value)
    if (stop) onCleanup(stop)
  }, { flush: 'post' })
  watch(immersiveHome, active => {
    document.documentElement.classList.toggle('immersive-home-lock', active)
  }, { immediate: true })
  // The Pigment scene chosen on the home stage is also the site palette.
  // Sync so a view transition snapshots the new colour in its update callback.
  watch(() => pigmentFor(homeModeControls.activeSceneFor('pigment').id).id, id => {
    document.documentElement.dataset.pigment = id
  }, { immediate: true, flush: 'sync' })
})
onUnmounted(() => {
  stopHomeOpening?.()
  if (typeof document !== 'undefined') document.documentElement.classList.remove('immersive-home-lock')
})
const academicReading = computed(() => usesAcademicReading('/' + page.value.relativePath, frontmatter.value))
const htmlNotebook = computed(() => supportsHtmlNotebook(frontmatter.value))
const paperNotebook = computed(() => usesPaperNotebook('/' + page.value.relativePath, frontmatter.value))
const paperAuthor=ref(false)
const paperBoxMode = ref(false)
watch(() => page.value.relativePath, () => {
  paperBoxMode.value = false
  paperAuthor.value = false
}, { flush: 'sync' })
const sectionClass = computed(() => {
  const section = sectionFor('/' + page.value.relativePath)
  return section ? 'section-' + section.id : ''
})
</script>
<template>
  <Layout :data-visual-style="visualStyle.id" :class="[sectionClass, { 'academic-reading': academicReading, 'pixel-mountain-home': pixelHome, 'immersive-home-active': immersiveHome, 'paper-notebook-layout': paperNotebook, 'has-notebook-tools': htmlNotebook && paperAuthor }]">
    <template #layout-top>
      <ClientOnly><ImmersiveHomeStage v-if="immersiveHome" /></ClientOnly>
      <picture v-if="!immersiveHome && visualStyle.iconSet === 'pixel'" class="mh-world" aria-hidden="true">
        <source :media="heroMobileMedia" :srcset="withBase(heroImageFor(visualStyle, isDark, true))" />
        <img :src="withBase(heroImageFor(visualStyle, isDark, false))" alt="" fetchpriority="high" />
      </picture>
      <picture v-else-if="!immersiveHome && visualStyle.iconSet === 'grace'" class="grace-world" aria-hidden="true">
        <source :media="gracePortraitMedia" :srcset="withBase(heroImageFor(visualStyle, isDark, true))" />
        <img :src="withBase(heroImageFor(visualStyle, isDark, false))" alt="" fetchpriority="high" />
      </picture>
      <ClientOnly>
        <picture v-if="!immersiveHome && frontmatter.layout !== 'home' && visualStyle.iconSet === 'paper'" class="paper-world" aria-hidden="true">
          <img :src="withBase(heroImageFor(visualStyle, isDark, false))" alt="" decoding="async" fetchpriority="low" />
        </picture>
      </ClientOnly>
      <GraceReadingPortrait v-if="visualStyle.iconSet === 'grace' && academicReading" :key="'grace:' + page.relativePath" />
      <MonsterReadingPortrait v-if="visualStyle.iconSet === 'pixel' && academicReading" :key="'mh:' + page.relativePath" />
      <PixelThemeFilter /><ClientOnly><ReadingProgress v-if="academicReading" /></ClientOnly>
    </template>
    <template #nav-bar-content-before><SearchDialog /></template>
    <template #nav-bar-title-before><img class="logo visual-logo" :src="withBase(visualStyle.assets.logo)" alt="seagull 首页" width="36" height="36" /></template>
    <template #nav-bar-content-after><NavActions /></template>
    <template #home-hero-info><HomeHero /></template>
    <template #doc-top>
      <ReaderNavigation :outline-in-drawer="paperNotebook">
        <template v-if="htmlNotebook && paperAuthor" #actions>
          <button aria-label="框选批注" title="框选批注 (B)" :aria-pressed="paperBoxMode" @click="paperBoxMode=!paperBoxMode">
            <ReaderIcon name="box" /><span class="notebook-tool-label">框选</span>
          </button>
        </template>
      </ReaderNavigation>
      <ClientOnly>
        <HtmlNotebook v-if="htmlNotebook" :key="page.relativePath" v-model:box-mode="paperBoxMode"
          :document="'html:'+page.relativePath" :title="page.title" :docked="paperNotebook" @author="paperAuthor=$event" />
      </ClientOnly>
    </template>
    <template #doc-before>
      <ArticleContext v-if="academicReading" />
      <div v-if="frontmatter.status === 'draft'" class="draft-notice">本文仍在写作中，内容尚未完成。</div>
    </template>
    <template #doc-after><RelatedReading v-if="academicReading" /></template>
    <template #layout-bottom>
      <ClientOnly>
        <ReadingMedia />
        <MathTexCopy v-if="academicReading" :key="page.relativePath" :box-mode="paperBoxMode" />
        <KnowledgeGraphModal />
      </ClientOnly>
    </template>
  </Layout>
</template>
