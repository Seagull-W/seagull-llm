<script setup lang="ts">
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'
import { sectionFor, topicTags } from '../content-catalog'
import SectionArtwork from './SectionArtwork.vue'
import GraceEmblem from './GraceEmblem.vue'
import { useVisualStyle } from '../theme/visual-styles'
import '../theme/styles/reader-editions.css'
const { page, frontmatter } = useData()
const style = useVisualStyle()
const section = computed(() => sectionFor('/' + page.value.relativePath))
const tags = computed(() => topicTags(frontmatter.value.tags || []))
const authorship = computed(() => {
  const value = frontmatter.value.authorship
  return value === 'human' || value === 'ai' ? value : undefined
})
</script>
<template>
  <div class="article-context">
    <div v-if="section && style.iconSet !== 'cinema'" class="reader-imprint" aria-hidden="true">
      <GraceEmblem v-if="style.iconSet === 'grace'" :section="section.id" />
      <img v-else-if="style.iconSet === 'pixel'" class="mh-imprint-logo" :src="withBase(style.assets.logo)" alt="" width="30" height="30" />
      <SectionArtwork v-else :section="section.id" />
    </div>
    <div class="article-context-copy">
      <nav aria-label="当前位置"><a :href="withBase('/')">首页</a><span aria-hidden="true">/</span><a v-if="section" class="section-link" :href="withBase('/' + section.id + '/')">{{ section.title }}</a><time v-if="frontmatter.date" :datetime="String(frontmatter.date)">{{ String(frontmatter.date).slice(0, 10) }}</time><span v-if="authorship" class="article-authorship" :data-authorship="authorship" :title="authorship === 'human' ? '人工调研' : 'AI 调研'"><svg v-if="authorship === 'human'" width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="4.75" r="2.75" /><path d="M2.75 13.75c0-2.6 2.35-4.25 5.25-4.25s5.25 1.65 5.25 4.25" /></svg><svg v-else width="11" height="11" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 1.25L9.55 6.45L14.75 8L9.55 9.55L8 14.75L6.45 9.55L1.25 8L6.45 6.45Z" /></svg>{{ authorship === 'human' ? '人工调研' : 'AI 调研' }}</span></nav>
      <nav v-if="tags.length" class="article-topics" aria-label="文章主题"><a v-for="tag in tags" :key="tag" :href="withBase('/tags') + '#' + encodeURIComponent(tag)">{{ tag }}</a></nav>
    </div>
  </div>
</template>
<style scoped>
.article-context {
  display:flex; align-items:center; gap:10px; max-width:var(--reading-measure);
  margin:0 auto 14px; font:12px/1.55 var(--vp-font-family-base); color:var(--vp-c-text-2);
}
.reader-imprint { flex:none; width:34px; }
.article-context .reader-imprint :deep(svg),
.article-context .reader-imprint .mh-imprint-logo { display:block; width:100%; height:auto; }
.article-context-copy { flex:1; min-width:0; display:flex; flex-wrap:wrap; align-items:baseline; gap:2px 16px; }
nav { min-width:0; display:flex; flex-wrap:wrap; align-items:baseline; gap:2px 8px; }
.section-link { font-weight:600; color:var(--vp-c-text-1); }
time { font-variant-numeric:tabular-nums; }
.article-authorship {
  display:inline-flex; align-items:center; gap:4px;
  padding:0 7px; border-radius:999px; font-size:11px; line-height:1.5; font-weight:550; white-space:nowrap;
  border:1px solid color-mix(in srgb, var(--vp-c-text-2) 28%, transparent);
  background:color-mix(in srgb, var(--vp-c-text-2) 7%, transparent);
  color:var(--vp-c-text-2);
}
.article-authorship[data-authorship='human'] {
  border-color:color-mix(in srgb, var(--vp-c-brand-1) 42%, transparent);
  background:color-mix(in srgb, var(--vp-c-brand-1) 12%, transparent);
  color:var(--vp-c-brand-1);
}
.article-authorship svg { flex:none; }
.article-topics { column-gap:10px; }
.article-topics a { overflow-wrap:anywhere; }
a:hover { color:var(--vp-c-brand-1); text-decoration:underline; }
</style>
