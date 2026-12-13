<script setup lang="ts">
import { computed } from 'vue'
import { useData } from 'vitepress'
import { changeAppearance, setStainOrigin } from '../theme/appearance-motion'
import { useHomeModeControls } from '../theme/immersive-home'
import { pigmentFor, pigments, pigmentScenePrefix, type PigmentId } from '../theme/pigment'

const { frontmatter } = useData()
const homeMode = useHomeModeControls()

const current = computed(() => pigmentFor(homeMode?.activeSceneFor('pigment').id))
const currentIndex = computed(() => pigments.findIndex(item => item.id === current.value.id) + 1)

function pick(id: PigmentId, event: MouseEvent) {
  if (!homeMode || id === current.value.id) return
  const box = (event.currentTarget as HTMLElement | null)?.getBoundingClientRect()
  if (box) setStainOrigin(box.left + box.width / 2, box.top + box.height / 2)
  changeAppearance('pigment', () => homeMode.selectScene('pigment', pigmentScenePrefix + id))
}
</script>

<template>
  <section class="pigment-hero" aria-label="Pigment 首页主色板">
    <div class="pigment-field">
      <div class="pigment-no">No.0{{ currentIndex }} · Pigment</div>
      <div>
        <h2 class="pigment-name">{{ current.name }}</h2>
        <div class="pigment-en">{{ current.en }}</div>
        <div class="pigment-meta">
          <span><small>HEX</small><b>{{ current.hex }}</b></span>
          <span><small>ERA</small><b>{{ current.year }}</b></span>
        </div>
      </div>
    </div>

    <div class="pigment-side">
      <h1 class="seagull-hero-heading">
        <span class="seagull-hero-wordmark" aria-label="SEAGULL">
          <span aria-hidden="true">S<span class="wordmark-e">E</span><span class="wordmark-a">A</span>GULL</span>
        </span>
        <span class="seagull-hero-title">{{ frontmatter.hero?.text || '自由探索、坚韧前行、始终热爱' }}</span>
      </h1>
      <p v-if="frontmatter.hero?.tagline" class="seagull-hero-tagline">{{ frontmatter.hero.tagline }}</p>

      <div class="pigment-specimen">
        <div class="pigment-label">藏品说明 · {{ current.origin }}</div>
        <p>{{ current.story }}</p>
      </div>

      <div class="pigment-index">
        <div class="pigment-label">六种颜料 · 按年代</div>
        <div class="pigment-index-row" role="radiogroup" aria-label="切换颜料">
          <button
            v-for="item in pigments"
            :key="item.id"
            type="button"
            role="radio"
            :aria-checked="item.id === current.id"
            @click="pick(item.id, $event)"
          >
            <i :style="{ background: item.hex }" aria-hidden="true" />
            <span>{{ item.name }}</span>
            <small>{{ item.year }}</small>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.pigment-hero {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
  min-height: 460px;
  border: 1px solid var(--pg-divider);
  border-radius: 2px;
  overflow: hidden;
  background: var(--pg-bg);
}
.pigment-field {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 28px 34px;
  background: var(--pg-base);
  color: var(--pg-on);
  box-shadow: inset 0 0 0 1px var(--pg-field-edge);
}
.pigment-no {
  font: 500 11.5px/1.4 var(--vp-font-family-mono);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--pg-on-muted);
}
.pigment-name {
  margin: 0;
  font: 600 clamp(44px, 5.4vw, 76px)/1.04 'Seagull Academic Serif', 'Noto Serif SC', serif;
  letter-spacing: 0.04em;
  color: var(--pg-on);
}
.pigment-en {
  margin-top: 12px;
  font-size: 14px;
  color: var(--pg-on-muted);
}
.pigment-meta {
  display: flex;
  gap: 24px;
  margin-top: 22px;
  font: 500 13px/1.4 var(--vp-font-family-mono);
  color: var(--pg-on);
}
.pigment-meta small {
  display: block;
  font-size: 10px;
  letter-spacing: 0.1em;
  color: var(--pg-on-muted);
}
.pigment-side {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 34px 36px 28px;
  background: var(--pg-bg);
}
.pigment-side .seagull-hero-heading {
  gap: 10px;
}
.pigment-side .seagull-hero-wordmark {
  font-size: clamp(34px, 3.6vw, 48px);
}
.pigment-side .seagull-hero-title {
  font-size: 16px;
  color: var(--pg-text-2);
}
.pigment-side .seagull-hero-tagline {
  margin: -10px 0 0;
  font-size: 12px;
  color: var(--pg-text-3);
}
.pigment-label {
  font: 500 11px/1.4 var(--vp-font-family-mono);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--pg-text-3);
}
.pigment-specimen {
  border-top: 1px solid var(--pg-text-1);
  padding-top: 12px;
}
.pigment-specimen p {
  margin: 8px 0 0;
  font-size: 14.5px;
  line-height: 1.75;
  color: var(--pg-text-2);
}
.pigment-index {
  margin-top: auto;
  border-top: 1px solid var(--pg-divider);
  padding-top: 14px;
}
.pigment-index-row {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
  margin-top: 10px;
}
.pigment-index-row button {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 5px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--pg-text-2);
  font-size: 12px;
  line-height: 1.3;
  text-align: left;
  cursor: pointer;
}
.pigment-index-row button i {
  display: block;
  width: 100%;
  height: 30px;
  box-shadow: inset 0 0 0 1px rgb(127 127 127 / .2);
}
.pigment-index-row button small {
  font: 500 10px/1.2 var(--vp-font-family-mono);
  color: var(--pg-text-3);
}
.pigment-index-row button:hover { color: var(--pg-text-1); }
.pigment-index-row button[aria-checked='true'] {
  color: var(--pg-text-1);
  font-weight: 600;
}
.pigment-index-row button[aria-checked='true'] i {
  box-shadow: inset 0 0 0 1px rgb(127 127 127 / .2), 0 3px 0 0 var(--pg-bg), 0 5px 0 0 var(--pg-text-1);
}
@media (max-width: 860px) {
  .pigment-hero { grid-template-columns: minmax(0, 1fr); }
  .pigment-field { min-height: 240px; padding: 22px 20px; }
  .pigment-side { padding: 24px 20px; }
  .pigment-index-row { grid-template-columns: repeat(3, minmax(0, 1fr)); row-gap: 12px; }
}
</style>
