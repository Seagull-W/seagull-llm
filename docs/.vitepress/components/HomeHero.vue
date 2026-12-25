<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useData, withBase } from 'vitepress'
import { defaultVisualStyle, heroImageFor, heroMobileMedia, useVisualStyle, visualStyles } from '../theme/visual-styles'
import { useHomeModeControls } from '../theme/immersive-home'
import { FRACTAL_DEFS, type FractalId } from './immersive/fractal-engine'
import FractalCanvas from './immersive/FractalCanvas.vue'
import FilmHero from './FilmHero.vue'
import GraceHero from './GraceHero.vue'
import PigmentHero from './PigmentHero.vue'

const { isDark, frontmatter } = useData()
const style = useVisualStyle()
const homeMode = useHomeModeControls()
const immersiveActive = computed(() => homeMode?.mode.value === 'immersive')
const frame = ref<HTMLElement>()
const heroFractal = ref<InstanceType<typeof FractalCanvas>>()
const mounted = ref(false)
const heroFractalReady = ref(false)
const heroFractalIndex = ref(0)
const heroFractalMag = ref('× 1.00')
const heroFractalMoved = ref(false)

const isFractalHero = computed(() => style.value.id === 'paper-coast')
const currentHeroFractal = computed(() => FRACTAL_DEFS[heroFractalIndex.value] || FRACTAL_DEFS[0])
const heroFractalId = computed<FractalId>(() => currentHeroFractal.value.id)

const edition = computed(() => style.value.id + (isDark.value ? '-night' : '-day'))
const shownEdition = ref('')
const loadImage = computed(() => shownEdition.value === edition.value)
const preloadMargin = 192
let observer: IntersectionObserver | undefined

function cycleHeroFractal() {
  heroFractalIndex.value = (heroFractalIndex.value + 1) % FRACTAL_DEFS.length
}

function onHeroTelemetry(payload: { magnification: string; moved: boolean }) {
  heroFractalMag.value = payload.magnification
  heroFractalMoved.value = payload.moved
}

function forwardHeroPointer(event: PointerEvent, phase: 'down' | 'move' | 'up') {
  if (!isFractalHero.value) return
  if (phase === 'down') {
    if ((event.target as HTMLElement | null)?.closest('.hero-fractal-bar, button, a')) return
    try {
      ;(event.currentTarget as HTMLElement | null)?.setPointerCapture(event.pointerId)
    } catch { /* Ignore capture failures on synthetic events. */ }
    heroFractal.value?.onPointerDown(event)
  } else if (phase === 'move') {
    heroFractal.value?.onPointerMove(event)
  } else {
    heroFractal.value?.onPointerUp(event)
  }
}

// Keep the current image when scrolling away. A new edition gets its full
// image only when the reader is near the hero again.
function requestIfNear() {
  if (!frame.value) return
  const box = frame.value.getBoundingClientRect()
  const near = !('IntersectionObserver' in window) || (box.bottom >= -preloadMargin && box.top <= innerHeight + preloadMargin)
  if (near) shownEdition.value = edition.value
}
watch(edition, requestIfNear)
watch(immersiveActive, active => {
  if (active) heroFractalReady.value = false
})
onMounted(() => {
  mounted.value = true
  requestIfNear()
  if (frame.value && 'IntersectionObserver' in window) {
    observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) shownEdition.value = edition.value
    }, { rootMargin: `${preloadMargin}px 0px` })
    observer.observe(frame.value)
  }
})
onUnmounted(() => observer?.disconnect())

// Static HTML has no access to preferences. CSS can show the default artwork
// before hydration (also with JS off) without fetching it for returning readers.
const paper = visualStyles[defaultVisualStyle].assets
const paperSources = {
  '--paper-day': `url("${withBase(paper.heroLight)}")`,
  '--paper-night': `url("${withBase(paper.heroDark)}")`,
  '--paper-mobile': `url("${withBase(paper.mobile)}")`,
  '--paper-mobile-night': `url("${withBase(paper.mobileDark || paper.mobile)}")`,
}
</script>

<template>
  <div ref="frame">
    <FilmHero v-if="style.iconSet === 'cinema'" :load-image="loadImage" />
    <GraceHero v-else-if="style.iconSet === 'grace'" />
    <PigmentHero v-else-if="style.iconSet === 'pigment'" />
    <div
      v-else
      class="home-illustrated-hero"
      :class="{ 'is-fractal': isFractalHero, 'is-dark': isDark, 'is-light': !isDark }"
      @pointerdown="forwardHeroPointer($event, 'down')"
      @pointermove="forwardHeroPointer($event, 'move')"
      @pointerup="forwardHeroPointer($event, 'up')"
      @pointercancel="forwardHeroPointer($event, 'up')"
    >
      <span v-if="!mounted" class="hero-art paper-first-paint is-fractal-ssr" :style="paperSources" aria-hidden="true"></span>

      <ClientOnly>
        <Teleport to=".Layout">
          <div v-if="isFractalHero && !immersiveActive" class="fractal-home-world" aria-hidden="true">
            <picture v-if="loadImage" class="fractal-world-poster" :class="{ 'is-hidden': heroFractalReady }">
              <source :media="heroMobileMedia" :srcset="withBase(heroImageFor(style, isDark, true))" />
              <img :src="withBase(heroImageFor(style, isDark, false))" alt="" width="1920" height="1080" fetchpriority="high" />
            </picture>
            <FractalCanvas
              v-if="loadImage"
              ref="heroFractal"
              :fractal-id="heroFractalId"
              :is-dark="isDark"
              :wheel-zoom="false"
              :paused="false"
              :pause-on-scroll="true"
              @ready="heroFractalReady = true"
              @telemetry="onHeroTelemetry"
            />
          </div>
        </Teleport>
      </ClientOnly>

      <div class="hero-copy">
        <h1 class="seagull-hero-heading"><span class="seagull-hero-wordmark" aria-label="SEAGULL"><span aria-hidden="true">S<span class="wordmark-e">E</span><span class="wordmark-a">A</span>GULL</span></span><span class="seagull-hero-title">{{ frontmatter.hero.text }}</span></h1>
        <p class="seagull-hero-tagline">{{ frontmatter.hero.tagline }}</p>
      </div>

      <div v-if="isFractalHero" class="hero-fractal-bar" role="group" aria-label="分形画布控制">
        <button type="button" class="hero-fr-btn" title="切换分形" @click="cycleHeroFractal">{{ currentHeroFractal.name }}</button>
        <span class="hero-fr-mag">{{ heroFractalMag }}</span>
        <button type="button" class="hero-fr-btn hero-fr-icon" aria-label="放大分形" title="放大" @click="heroFractal?.zoomStep(0.8)">+</button>
        <button type="button" class="hero-fr-btn hero-fr-icon" aria-label="缩小分形" title="缩小" @click="heroFractal?.zoomStep(-0.8)">−</button>
        <button v-if="heroFractalMoved" type="button" class="hero-fr-btn" title="重置分形视角" @click="heroFractal?.resetView()">重置</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.home-illustrated-hero { position:relative; isolation:isolate; display:flex; align-items:center; min-height:380px; overflow:hidden; border-radius:8px; }
.home-illustrated-hero.is-fractal {
  isolation:auto; overflow:visible; border-radius:0; background:transparent; border:0;
  min-height:clamp(220px, 30vh, 300px); cursor:grab;
}
.home-illustrated-hero.is-fractal:active { cursor:grabbing; }
.hero-art { position:absolute; inset:0; z-index:-2; pointer-events:none; transition:opacity 0.25s ease; }
.paper-first-paint { --paper-poster:var(--paper-day); background-position:center center; background-size:cover; background-repeat:no-repeat; }
html.dark .paper-first-paint { --paper-poster:var(--paper-night); }
html:not([data-visual-style]) .paper-first-paint,
html[data-visual-style='paper-coast'] .paper-first-paint { background-image:var(--paper-poster); }
.hero-copy { width:57%; padding:48px 0 56px 40px; pointer-events:none; }
.home-illustrated-hero.is-fractal .hero-copy { width:62%; padding:24px 0 36px 0; }
.home-illustrated-hero.is-fractal.is-light .seagull-hero-wordmark {
  color:#0c1020;
  -webkit-text-stroke:4.5px rgba(247, 246, 241, 0.94);
  paint-order:stroke fill;
}
.home-illustrated-hero.is-fractal.is-light .seagull-hero-title {
  color:#0c1020;
  font-weight:500;
  -webkit-text-stroke:3.4px rgba(247, 246, 241, 0.94);
  paint-order:stroke fill;
}
.home-illustrated-hero.is-fractal.is-light .seagull-hero-tagline {
  color:#1b2238;
  font-weight:500;
  -webkit-text-stroke:2.6px rgba(247, 246, 241, 0.92);
  paint-order:stroke fill;
}
.home-illustrated-hero.is-fractal.is-dark :is(.seagull-hero-wordmark, .seagull-hero-title) {
  color:#f4f2fc;
  text-shadow:0 2px 14px rgba(5, 4, 14, 0.86), 0 1px 3px rgba(5, 4, 14, 0.94);
}
.home-illustrated-hero.is-fractal.is-dark .seagull-hero-tagline {
  color:rgba(232, 229, 246, 0.88);
  text-shadow:0 1px 10px rgba(5, 4, 14, 0.88);
}
.seagull-hero-title { max-width:15em; text-wrap:balance; }

.hero-fractal-bar {
  position:absolute; right:0; bottom:8px; z-index:2; cursor:default;
  display:flex; align-items:center; gap:6px; flex-wrap:wrap;
  padding:4px 8px; border-radius:999px;
  border:1px solid var(--ui-edge);
  background:color-mix(in srgb, var(--vp-c-bg-alt) 78%, transparent);
  background-image:var(--ui-aero-sheen);
  box-shadow:var(--ui-sheen), var(--ui-shadow-sm);
  backdrop-filter:blur(12px); -webkit-backdrop-filter:blur(12px);
  font-size:12px; color:var(--vp-c-text-1);
}
.hero-fr-btn {
  padding:2px 8px; border:0; border-radius:999px;
  background:transparent; color:var(--vp-c-text-1); font-size:12px; cursor:pointer;
}
.hero-fr-btn:hover { background:color-mix(in srgb, var(--vp-c-brand-1) 14%, transparent); color:var(--vp-c-brand-1); }
.hero-fr-icon { width:24px; padding:2px 0; text-align:center; font-family:var(--vp-font-family-mono); }
.hero-fr-mag { font:11px/1 var(--vp-font-family-mono); color:var(--vp-c-text-2); padding-inline:2px; }

@media(min-width:640px) and (max-width:959px) {
  .home-illustrated-hero { min-height:320px; }
  .home-illustrated-hero.is-fractal { min-height:220px; }
  .hero-copy { width:54%; padding-left:28px; }
  .home-illustrated-hero.is-fractal .hero-copy { width:68%; padding-left:0; }
  .seagull-hero-wordmark { font-size:64px; }
  .seagull-hero-title { font-size:23px; }
}
@media(max-width:639px) {
  .home-illustrated-hero { min-height:240px; }
  .home-illustrated-hero.is-fractal { min-height:210px; }
  .hero-copy { width:100%; padding:24px 18px 54px; }
  .home-illustrated-hero.is-fractal .hero-copy { width:100%; padding:16px 0 48px; }
  .paper-first-paint { --paper-poster:var(--paper-mobile); background-position:center; background-size:cover; }
  html.dark .paper-first-paint { --paper-poster:var(--paper-mobile-night); }
  .seagull-hero-heading { gap:24px; }
  .seagull-hero-wordmark { font-size:clamp(36px,10vw,56px); }
  .seagull-hero-title { max-width:none; font-size:clamp(18px,4.7vw,20px); }
  .seagull-hero-tagline { max-width:23em; font-size:11px; }
  .hero-fractal-bar { right:0; bottom:4px; }
}
</style>
