<script setup lang="ts">
import { computed, ref } from 'vue'
import { withBase } from 'vitepress'
import SectionArtwork from './SectionArtwork.vue'
import { bilibiliSpaceUrl, scienceVideos } from '../data/videos'
import { useVisualStyle } from '../theme/visual-styles'

const props = defineProps<{ preview?: boolean }>()
const style = useVisualStyle()
const failedCovers = ref<Record<string, boolean>>({})
const videos = computed(() => props.preview ? scienceVideos.slice(0, 3) : scienceVideos)
</script>

<template>
  <section class="video-gallery" :data-index="style.iconSet" :class="{ 'is-preview': preview }" aria-labelledby="video-gallery-title">
    <header class="gallery-header">
      <SectionArtwork v-if="style.iconSet === 'pixel' && !preview" class="video-emblem" section="videos" />
      <div class="gallery-heading">
        <p v-if="style.iconSet !== 'pixel'" class="eyebrow">通过视频，一起学习</p>
        <component :is="preview ? 'h2' : 'h1'" id="video-gallery-title">科普视频</component>
        <p class="gallery-intro">用画面和讲解分享知识，让抽象的概念更容易理解。</p>
      </div>
      <a v-if="preview" class="gallery-link" :href="withBase('/videos/')">查看全部视频 <span aria-hidden="true">→</span></a>
      <a v-else class="gallery-link" :href="bilibiliSpaceUrl" target="_blank" rel="noopener noreferrer">Bilibili 主页 <span aria-hidden="true">↗</span></a>
    </header>

    <div v-if="videos.length" class="video-grid" :class="{ 'two-columns': videos.length === 2 }">
      <a
        v-for="(video,i) in videos"
        :key="video.bvid"
        :id="preview ? undefined : video.bvid"
        class="video-card"
        :href="`https://www.bilibili.com/video/${video.bvid}/`"
        target="_blank"
        rel="noopener noreferrer"
        :aria-label="`${video.title}，在 Bilibili 观看（新窗口）`"
        :aria-describedby="style.iconSet === 'pixel' && video.duration ? `runtime-${video.bvid}` : undefined"
      >
        <div class="video-cover">
          <img
            v-if="!failedCovers[video.bvid]"
            :src="withBase(video.cover)"
            :alt="`${video.title}的视频封面`"
            width="640"
            height="360"
            loading="lazy"
            decoding="async"
            referrerpolicy="no-referrer"
            @error="failedCovers[video.bvid] = true"
          />
          <span v-else class="cover-fallback">{{ video.title }}</span>
          <span v-if="style.iconSet !== 'pixel'" class="source-badge">{{ video.source }}</span>
          <span class="play-icon" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
          </span>
          <span v-if="video.duration" :id="`runtime-${video.bvid}`" class="duration">{{ video.duration }}</span>
        </div>
        <div class="video-info">
          <div class="video-meta">
            <span v-if="style.iconSet === 'pixel'" class="video-source">{{ video.source }}</span>
            <span v-else class="video-reel" aria-hidden="true">{{ String(i + 1).padStart(2,'0') }}</span>
            <time :datetime="video.publishedAt">{{ video.publishedAt }}</time>
          </div>
          <h3>{{ video.title }}</h3>
          <p class="video-description">{{ video.description }}</p>
          <span class="watch-link">在 Bilibili 观看 <span aria-hidden="true">↗</span></span>
        </div>
      </a>
    </div>
    <div v-else class="space-entry">
      <span class="space-mark" aria-hidden="true">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="6" width="18" height="14" rx="3"/><path d="m7 2 3 4m7-4-3 4M10 10l5 3-5 3z"/></svg>
      </span>
      <div>
        <h3>在 Bilibili 看我的科普视频</h3>
        <p>视频卡片正在整理中，已发布的内容可以前往 Bilibili 主页查看。</p>
      </div>
      <a class="space-button" :href="bilibiliSpaceUrl" target="_blank" rel="noopener noreferrer">前往观看 <span aria-hidden="true">↗</span></a>
    </div>
  </section>
</template>

<style scoped>
.video-gallery { max-width: 1152px; margin: 0 auto; padding: 64px 24px 80px; }
.gallery-header { display: flex; align-items: end; justify-content: space-between; gap: 24px; margin-bottom: 28px; }
.eyebrow { color: var(--vp-c-brand-1); font-size: 13px; font-weight: 600; letter-spacing: .08em; margin-bottom: 8px; }
h1, h2 { color: var(--vp-c-text-1); font-size: 30px; line-height: 1.3; font-weight: 700; }
.gallery-intro { margin-top: 12px; color: var(--vp-c-text-2); line-height: 1.7; }
.gallery-link, .watch-link { color: var(--vp-c-brand-1); font-size: 14px; font-weight: 600; }
.gallery-link { flex-shrink: 0; padding: 8px 0; }
.gallery-link:hover { text-decoration: underline; }
.video-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; }
.video-grid.two-columns { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.video-card { display: flex; flex-direction: column; overflow: hidden; border: 1px solid var(--vp-c-border); border-radius: 16px; background: var(--glass-bg); box-shadow: var(--glass-shadow); text-decoration: none; transition: border-color .2s, box-shadow .2s; }
.video-card:hover { border-color: var(--vp-c-brand-1); box-shadow: var(--glass-shadow-hover); }
/* The whole card is one link; only the title carries the link underline on hover or focus. */
.video-card:is(:hover,:focus-visible) h3 { text-decoration: underline; text-underline-offset: .2em; }
a:focus-visible { outline: 3px solid var(--vp-c-brand-1); outline-offset: 4px; }
.video-cover { position: relative; aspect-ratio: 16 / 9; overflow: hidden; background: var(--vp-c-bg-soft); }
.video-cover img { width: 100%; height: 100%; object-fit: cover; }
.cover-fallback { display: flex; align-items: center; justify-content: center; height: 100%; padding: 32px; color: var(--vp-c-text-2); text-align: center; }
.source-badge, .duration { position: absolute; padding: 3px 8px; border-radius: 6px; color: #fff; background: rgba(0, 0, 0, .65); font-size: 12px; line-height: 1.6; }
.source-badge { top: 12px; left: 12px; }
.duration { bottom: 12px; right: 12px; font-variant-numeric: tabular-nums; }
.play-icon { position: absolute; display: grid; place-items: center; left: 16px; bottom: 12px; width: 38px; height: 38px; border-radius: 50%; background: rgba(0, 0, 0, .65); color: #fff; }
.video-info { display: flex; flex-direction: column; flex: 1; padding: 20px; }
time { color: var(--vp-c-text-2); font-size: 12px; }
.video-info h3 { margin-top: 8px; color: var(--vp-c-text-1); font-size: 17px; font-weight: 600; line-height: 1.6; }
.video-description { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; margin: 10px 0 20px; color: var(--vp-c-text-2); font-size: 14px; line-height: 1.8; }
.watch-link { margin-top: auto; }
.space-entry { display: flex; align-items: center; gap: 20px; padding: 28px; border: 1px solid var(--vp-c-border); border-radius: 16px; background: var(--glass-bg); }
.space-mark { display: grid; place-items: center; flex-shrink: 0; width: 64px; height: 64px; border-radius: 16px; color: var(--vp-c-brand-1); background: var(--grad-accent-soft); }
.space-entry h3 { font-size: 18px; font-weight: 600; line-height: 1.5; }
.space-entry p { margin-top: 6px; font-size: 14px; line-height: 1.8; color: var(--vp-c-text-2); }
.space-button { flex-shrink: 0; margin-left: auto; padding: 10px 18px; border-radius: 24px; background: var(--vp-c-brand-1); color: var(--vp-c-bg); font-size: 14px; font-weight: 600; }
.space-button:hover { background: var(--vp-c-brand-2); }
@media (min-width: 640px) { .video-gallery { padding-left: 48px; padding-right: 48px; } }
@media (min-width: 960px) { .video-gallery { padding-left: 0; padding-right: 0; } }
@media (max-width: 959px) { .video-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 639px) {
  .video-gallery { padding-top: 40px; padding-bottom: 48px; }
  .gallery-header { align-items: start; flex-direction: column; gap: 12px; }
  .video-grid, .video-grid.two-columns { grid-template-columns: 1fr; }
  .space-entry { flex-wrap: wrap; padding: 24px; }
  .space-entry > div { flex: 1; min-width: 160px; }
  .space-button { margin-left: 0; }
  h1, h2 { font-size: 26px; }
}
@media (prefers-reduced-motion: reduce) { .video-card { transition: none; } }
.video-meta { display:flex; gap:12px; align-items:baseline; }
.video-reel { display:none; }
.video-gallery[data-index='paper'] .video-card { border:0; border-top:1px solid var(--vp-c-divider); border-radius:0; background:transparent; padding-top:12px; }
.video-gallery[data-index='paper'] .video-info { padding:10px 0; }
.video-gallery[data-index='paper'] .video-info h3 { font-family:'Seagull Academic Serif',SimSun,serif; }
.video-gallery[data-index='paper'] .source-badge,.video-gallery[data-index='cinema'] .source-badge { display:none; }
.video-gallery[data-index='pixel']:not(.is-preview) .gallery-header {
  display:grid; grid-template-columns:auto minmax(0, 1fr) auto; align-items:center;
  gap:8px clamp(12px, 2vw, 24px); padding:16px 0; border-block:1px solid var(--vp-c-divider);
}
.video-gallery[data-index='pixel'] .video-emblem { width:90px; height:66px; }
.video-gallery[data-index='pixel'] .gallery-link { display:inline-flex; align-items:center; gap:4px; min-height:44px; }
.video-gallery[data-index='pixel'] .video-grid { gap:clamp(14px, 2vw, 24px); }
.video-gallery[data-index='pixel'] .video-card {
  min-width:0; padding:0; border:1px solid var(--vp-c-border); border-bottom:2px solid var(--pixel-edge);
  box-shadow:none; background:var(--pixel-panel);
}
.video-gallery[data-index='pixel'] .video-card:is(:hover,:focus-visible) { border-color:var(--vp-c-brand-1); box-shadow:none; }
.video-gallery[data-index='pixel'] .video-card:is(:hover,:focus-visible) .watch-link { text-decoration:underline; text-underline-offset:.2em; }
.video-gallery[data-index='pixel'] .video-info { padding:14px clamp(14px, 2vw, 22px) 18px; }
.video-gallery[data-index='pixel'] .video-info h3 { margin:6px 0 0; font-size:clamp(17px, 1.5vw, 21px); overflow-wrap:anywhere; }
.video-gallery[data-index='pixel'] .video-meta { gap:8px 12px; flex-wrap:wrap; font:12px/1.5 var(--vp-font-family-mono); color:var(--vp-c-text-2); }
.video-gallery[data-index='pixel'] .video-source { padding-right:12px; border-right:1px solid var(--pixel-edge); }
.video-gallery[data-index='pixel'] :is(.play-icon,.duration) {
  inset:auto auto 8px 8px; height:28px; background:#132944; color:#f4f8ff; border-radius:0;
}
.video-gallery[data-index='pixel'] .play-icon { width:30px; }
.video-gallery[data-index='pixel'] .duration {
  display:flex; align-items:center; left:38px; padding:0 8px 0 0; font:600 12px/1 var(--vp-font-family-mono);
}
.video-gallery[data-index='pixel'] .cover-fallback { color:#e5efff; background:#243f63; }
/* The mountain home has a narrow reading column even on a wide screen. */
.video-gallery[data-index='pixel'].is-preview { container-type:inline-size; }
.video-gallery[data-index='pixel'].is-preview .video-grid {
  grid-template-columns:minmax(0,1fr); gap:0;
  background:color-mix(in srgb,var(--pixel-panel) 58%,transparent);
}
.video-gallery[data-index='pixel'].is-preview .video-card {
  display:grid; grid-template-columns:clamp(90px,30%,170px) minmax(0,1fr); align-items:center;
  gap:clamp(10px,2.5cqi,18px); padding:clamp(12px,2.5cqi,18px);
  background:transparent; border:0; border-bottom:1px solid var(--vp-c-divider); box-shadow:none;
}
.video-gallery[data-index='pixel'].is-preview .video-card:is(:hover,:focus-visible) { background:var(--ui-control-hover); }
.video-gallery[data-index='pixel'].is-preview .video-info { min-width:0; padding:0; }
.video-gallery[data-index='pixel'].is-preview .video-info h3 { font:600 clamp(16px,3.2cqi,19px)/1.5 var(--vp-font-family-base); }
.video-gallery[data-index='pixel'].is-preview .video-description { -webkit-line-clamp:2; margin:5px 0 0; font-size:13px; }
.video-gallery[data-index='pixel'].is-preview .watch-link { margin-top:6px; font-size:12px; }
.video-gallery[data-index='pixel'].is-preview :is(.cover-fallback,.duration,.play-icon) {
  background:var(--vp-c-bg-alt); color:var(--vp-c-text-1);
}
@container (max-width:410px) {
  .video-gallery[data-index='pixel'].is-preview .video-card { align-items:start; padding:12px 8px; gap:10px; }
  .video-gallery[data-index='pixel'].is-preview .video-meta { gap:3px 6px; }
  .video-gallery[data-index='pixel'].is-preview .video-source { padding-right:6px; }
  .video-gallery[data-index='pixel'].is-preview :is(.duration,.play-icon) { height:20px; bottom:3px; }
  .video-gallery[data-index='pixel'].is-preview .play-icon { left:3px; width:20px; }
  .video-gallery[data-index='pixel'].is-preview .duration { left:23px; padding-right:4px; font-size:10px; }
}
@media (max-width:639px) {
  .video-gallery[data-index='pixel']:not(.is-preview) .gallery-header { grid-template-columns:60px minmax(0, 1fr); }
  .video-gallery[data-index='pixel'] .video-emblem { width:60px; height:44px; align-self:start; }
  .video-gallery[data-index='pixel']:not(.is-preview) .gallery-link { grid-column:2; justify-self:start; }
  .video-gallery[data-index='pixel'].is-preview .gallery-header { flex-direction:row; align-items:center; flex-wrap:wrap; gap:0 12px; }
}
.video-gallery[data-index='cinema'] .video-card { border:0; border-radius:0; background:transparent; }
.video-gallery[data-index='cinema'] .video-cover { aspect-ratio:1.85; }
.video-gallery[data-index='cinema'] .video-info { padding:12px 0; border-bottom:1px solid var(--vp-c-divider); }
.video-gallery[data-index='cinema'] .video-reel { display:inline; font:italic 20px Georgia,serif; color:var(--vp-c-brand-1); }
.video-gallery[data-index='cinema'] .video-info h3 { font:500 19px/1.5 'Seagull Academic Serif',SimSun,serif; }
.video-gallery[data-index='cinema'] .play-icon { width:28px; height:28px; left:7px; bottom:7px; background:#1a1b16aa; }
.video-gallery[data-index='grace'] .video-grid { grid-template-columns:1fr; gap:0; }
/* The rows sit on the landscape, so each keeps its own dark ground; light grass must not show through the text. */
.video-gallery[data-index='grace'] .video-card { flex-direction:row; align-items:center; gap:clamp(14px,3vw,34px); border:0; border-bottom:1px solid var(--grace-etch); border-radius:0; background:#1b211ee6; padding:18px clamp(12px,2vw,24px); }
.video-gallery[data-index='grace'] .video-cover { width:clamp(130px,24%,240px); flex:none; }
.video-gallery[data-index='grace'] .video-info { padding:0; }
.video-gallery[data-index='grace'] .video-description { margin:5px 0 8px; }
.video-gallery[data-index='grace'] .video-info h3 { font-family:var(--grace-serif); }
@media(min-width:780px) {
  .video-gallery[data-index='paper'] .video-card { display:grid; grid-template-columns:minmax(0,.8fr) minmax(0,1fr); gap:18px; align-items:start; }
  .video-gallery[data-index='paper'] .video-info { padding:0 0 8px; }
}
@media(max-width:539px) {
  .video-gallery[data-index='grace'] .video-cover { width:96px; }
  .video-gallery[data-index='grace'] .video-info h3 { font-size:15px; }
  .video-gallery[data-index='grace'] .source-badge,.video-gallery[data-index='grace'] .play-icon { display:none; }
  .video-gallery[data-index='grace'] .duration { inset:auto 0 0 auto; border-radius:0; }
  .video-gallery[data-index='grace'] .video-description { -webkit-line-clamp:2; font-size:12px; }
}
</style>
