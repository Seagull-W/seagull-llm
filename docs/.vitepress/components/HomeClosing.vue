<script setup lang="ts">
import { useData, withBase } from 'vitepress'
import { closingImageFor, heroMobileMedia, useVisualStyle } from '../theme/visual-styles'
import { useHomeModeControls } from '../theme/immersive-home'
import FilmClosingScene from './FilmClosingScene.vue'

const style = useVisualStyle()
const homeMode = useHomeModeControls()
const { isDark } = useData()

function openGraph() {
  window.dispatchEvent(new Event('seagull-graph'))
}
function enterImmersive() {
  homeMode?.setMode('immersive')
}
</script>

<template>
  <footer class="home-colophon" :data-index="style.iconSet" aria-label="首页结尾">
    <FilmClosingScene v-if="style.iconSet === 'cinema'" />

    <div v-else-if="style.iconSet === 'paper'" class="closing-panorama paper-closing-scene">
      <picture>
        <source :media="heroMobileMedia" :srcset="withBase(closingImageFor(style, isDark, true))" width="720" height="295" />
        <img :src="withBase(closingImageFor(style, isDark))" width="1680" height="520" loading="lazy" decoding="async" fetchpriority="low" alt="" />
      </picture>
      <div class="closing-overlay fractal-closing-overlay">
        <img class="closing-crest" :src="withBase(style.assets.logo)" width="34" height="34" alt="" />
        <p class="closing-motto">自由探索、坚韧前行、始终热爱</p>
        <small>Explore Freely · Persevere · Stay Passionate</small>
      </div>
    </div>

    <div v-else-if="style.iconSet === 'pixel'" class="closing-panorama mh-closing-scene">
      <img :src="withBase(closingImageFor(style, isDark))" loading="lazy" decoding="async" fetchpriority="low" alt="" />
      <div class="closing-overlay">
        <img class="closing-crest" :src="withBase(style.assets.logo)" width="34" height="34" alt="" />
        <p class="closing-motto">自由探索、坚韧前行、始终热爱</p>
        <small>Explore Freely · Persevere · Stay Passionate</small>
      </div>
    </div>

    <div v-else class="grace-colophon-card">
      <img class="closing-crest" :src="withBase(style.assets.logo)" width="32" height="32" alt="" />
      <p class="closing-motto">自由探索、坚韧前行、始终热爱</p>
      <small>Explore Freely · Persevere · Stay Passionate</small>
    </div>

    <div class="closing-line">
      <span class="closing-mark">
        {{ style.closingTitle }}<i v-if="style.iconSet === 'cinema'" lang="it">Fine</i>
      </span>
      <nav class="closing-links" aria-label="页尾快捷入口">
        <button v-if="homeMode" type="button" @click="enterImmersive">全画幅首页</button>
        <button type="button" @click="openGraph">知识星图</button>
        <a :href="withBase('/tags')">全部内容</a>
        <a href="#VPContent">返回页首 ↑</a>
      </nav>
    </div>
  </footer>
</template>

<style scoped>
.home-colophon {
  max-width: 1120px;
  margin: clamp(20px, 3vw, 36px) auto 0;
}
.closing-panorama {
  position: relative;
  display: block;
  overflow: hidden;
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, var(--vp-c-divider) 78%, transparent);
}
.closing-panorama > img,
.closing-panorama picture,
.closing-panorama picture > img {
  display: block;
  width: 100%;
  height: auto;
}
html[data-visual-style]:not([data-visual-style='paper-coast']) .paper-closing-scene { display: none; }
.paper-closing-scene { height: clamp(190px, 24vw, 260px); }
.paper-closing-scene picture, .paper-closing-scene picture > img { height: 100%; object-fit: cover; }
.fractal-closing-overlay {
  color: var(--vp-c-text-1);
  text-shadow: none;
}
.dark .fractal-closing-overlay {
  color: #f3f1fb;
  text-shadow: 0 2px 12px rgba(4, 3, 12, 0.72);
}

.mh-closing-scene {
  width: 100%;
  height: clamp(190px, 24vw, 260px);
  border-radius: 8px;
  border-color: color-mix(in srgb, var(--pixel-edge) 50%, var(--vp-c-divider));
}
.mh-closing-scene > img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 36%;
}
.mh-closing-scene::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(16, 12, 16, 0.18), rgba(16, 12, 16, 0.72));
}
.closing-overlay {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 20px;
  text-align: center;
  color: #f4ece0;
  text-shadow: 0 2px 14px rgba(0, 0, 0, 0.65);
}
.closing-crest {
  width: 32px;
  height: 32px;
  opacity: 0.92;
  margin-bottom: 2px;
}
.closing-motto {
  margin: 0;
  font: 500 clamp(17px, 2vw, 22px)/1.45 'Seagull Academic Serif', 'Noto Serif SC', SimSun, serif;
  letter-spacing: 0.08em;
}
.closing-overlay small, .grace-colophon-card small {
  font-size: 11px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  opacity: 0.76;
}

.grace-colophon-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: clamp(24px, 3.5vw, 38px) 20px;
  border-radius: 4px;
  border: 1px solid color-mix(in srgb, var(--grace-etch) 55%, var(--vp-c-divider));
  background: var(--grace-reading-surface);
  color: var(--vp-c-text-1);
  text-align: center;
}
.grace-colophon-card .closing-motto { font-family: var(--grace-serif); color: var(--vp-c-brand-1); }

.closing-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 18px;
  margin-top: 12px;
  padding: 12px 4px;
  border-top: 1px solid color-mix(in srgb, var(--vp-c-divider) 72%, transparent);
  color: var(--vp-c-text-2);
  font-size: 12.5px;
}
.closing-mark i { margin-left: 8px; font: italic 14px Georgia, serif; }
.closing-links {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 16px;
}
.closing-links a, .closing-links button {
  padding: 4px 0;
  color: var(--vp-c-brand-1);
  font-size: 12.5px;
  text-decoration: none;
  background: transparent;
  border: 0;
}
.closing-links a:is(:hover, :focus-visible),
.closing-links button:is(:hover, :focus-visible) {
  text-decoration: underline;
  text-underline-offset: .22em;
}
.home-colophon[data-index='paper'] .closing-mark { font-family: 'Seagull Academic Serif', SimSun, serif; letter-spacing: .04em; }
.home-colophon[data-index='pixel'] .closing-mark { font-family: var(--mh-serif); letter-spacing: .05em; }
.home-colophon[data-index='grace'] .closing-mark { font-family: var(--grace-serif); color: var(--vp-c-brand-1); letter-spacing: .06em; }

@media (max-width: 639px) {
  .mh-closing-scene { height: 190px; }
  .closing-line { padding-inline: 0; }
}
</style>
