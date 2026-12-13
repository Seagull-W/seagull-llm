<script setup lang="ts">
import { computed, inject, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useData, useRoute, withBase } from 'vitepress'
import { visualStyles, visualStyleControlsKey, useVisualStyle, type VisualStyleId } from '../theme/visual-styles'
import { cancelPicturePreview, changeAppearance, previewAppearancePicture, warmAppearancePicture } from '../theme/appearance-motion'
import ReaderIcon from './ReaderIcon.vue'

const controls = inject(visualStyleControlsKey)
const current = useVisualStyle()
const { isDark } = useData()
const mounted = ref(false)
const dark = computed(() => mounted.value && isDark.value)
const route = useRoute()
const trigger = ref<HTMLButtonElement>()
const dialog = ref<HTMLDialogElement>()
const opened = ref(false)
let previousOverflow = ''
let scrollLocked = false
let openedByKeyboard = false
let restoreFocus = false

onMounted(() => { mounted.value = true })

async function open(event: MouseEvent) {
  if (!dialog.value || opened.value) return
  openedByKeyboard = event.detail === 0
  restoreFocus = false
  opened.value = true
  await nextTick()
  if (!opened.value || !dialog.value) return
  previousOverflow = document.documentElement.style.overflow
  document.documentElement.style.overflow = 'hidden'
  scrollLocked = true
  dialog.value.showModal()
  // Keyboard users land on the current choice; pointer users get an unobscured preview.
  if (openedByKeyboard) dialog.value.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus()
  else dialog.value.focus()
}
function restore() {
  if (dialog.value?.open) return
  cancelPicturePreview()
  if (scrollLocked) { document.documentElement.style.overflow = previousOverflow; scrollLocked = false }
  if (!opened.value) return
  opened.value = false
  const shouldFocus = openedByKeyboard || restoreFocus
  openedByKeyboard = false
  restoreFocus = false
  if (shouldFocus) trigger.value?.focus({ preventScroll: true })
}
function close() { dialog.value?.close(); restore() }
function dismissOutside(event: MouseEvent) {
  if (event.target !== dialog.value) return
  const box = dialog.value.getBoundingClientRect()
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close()
}
function choose(id: VisualStyleId) {
  close()
  if (!controls || id === controls.selected.value) return
  warmAppearancePicture(visualStyles[id], isDark.value)
  changeAppearance(visualStyles[id].iconSet, () => controls.select(id))
}
function move(event: KeyboardEvent) {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
  const covers = [...(dialog.value?.querySelectorAll<HTMLButtonElement>('.style-cover') || [])]
  const active = covers.indexOf(document.activeElement as HTMLButtonElement)
  if (active < 0) return
  const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown'
  const columns = getComputedStyle(covers[active].parentElement!).gridTemplateColumns.split(' ').length
  if (vertical && columns === covers.length) return
  event.preventDefault()
  const step = vertical ? columns : 1
  const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown'
  const index = event.key === 'Home' ? 0 : event.key === 'End' ? covers.length - 1
    : (active + (forward ? step : -step) + covers.length) % covers.length
  covers[index]?.focus()
}
watch(() => route.path, close)
onUnmounted(() => { cancelPicturePreview(); dialog.value?.close(); if (scrollLocked) document.documentElement.style.overflow = previousOverflow })
</script>

<template>
  <div v-if="controls" class="style-switcher" :class="{ 'is-night': dark }">
    <button ref="trigger" class="style-trigger" type="button" aria-label="切换视觉风格" aria-haspopup="dialog" :aria-expanded="opened" aria-controls="style-book" :title="`当前：${current.name} · 翻阅风格`" @click="open">
      <span class="style-miniatures" aria-hidden="true"><span class="miniature-back"></span><span class="miniature-front" :data-style="current.id"><img :src="withBase(current.assets.logo)" alt="" width="24" height="24" /></span></span>
      <span class="style-trigger-label">{{ current.name }}</span>
    </button>
    <span class="sr-only" role="status">当前视觉风格：{{ current.name }}</span>
    <dialog id="style-book" ref="dialog" class="style-book" tabindex="-1" aria-labelledby="style-book-title" aria-describedby="style-book-hint" @cancel="restoreFocus = true" @close="restore" @click="dismissOutside" @keydown="move">
      <template v-if="opened">
        <header class="style-book-heading">
          <div><h2 id="style-book-title">换一片风景</h2><p id="style-book-hint">点选封面，换一种阅读氛围</p></div>
          <button class="style-book-close" type="button" aria-label="关闭风格选择" @click="close"><ReaderIcon name="close" /></button>
        </header>
        <div class="style-covers" role="group" aria-label="可选风格">
          <button v-for="(style, id) in visualStyles" :key="id" class="style-cover" :data-style="id" type="button" :aria-label="`切换为${style.name}`" :aria-pressed="current.id === id"
            @pointerenter="previewAppearancePicture(style, isDark)" @pointerleave="cancelPicturePreview"
            @focus="previewAppearancePicture(style, isDark)" @blur="cancelPicturePreview" @click="choose(id)">
            <span class="cover-scene" aria-hidden="true">
              <img class="cover-art" :src="withBase(dark ? style.assets.coverDark : style.assets.coverLight)" alt="" width="260" height="200" decoding="sync" fetchpriority="high" />
              <span class="cover-brand"><span>Seagull</span></span>
              <span class="cover-horizon"></span>
            </span>
            <span class="cover-caption"><strong>{{ style.name }}</strong><span v-if="current.id === id" class="cover-current"><ReaderIcon name="check" />使用中</span></span>
            <span class="cover-description">{{ style.description }}</span>
          </button>
        </div>
      </template>
    </dialog>
  </div>
</template>

<style scoped>
.style-switcher { --preview-paper:#f4f3ee; --preview-ink:#1a1d2e; }
.style-switcher.is-night { --preview-paper:#12101f; --preview-ink:#eceaf4; }
.style-trigger {
  display:flex; align-items:center; gap:9px; min-height:36px; padding:0 12px 0 8px;
  border:1px solid var(--ui-edge); border-radius:var(--ui-radius-pill);
  color:var(--vp-c-text-1); background:var(--ui-control-bg); background-image:var(--ui-aero-btn-gloss);
  box-shadow:var(--ui-sheen), var(--ui-shadow-sm); cursor:pointer;
  transition:border-color 150ms var(--ui-ease-out), background-color 150ms var(--ui-ease-out), transform 150ms var(--ui-ease-out), box-shadow 160ms var(--ui-ease-out);
}
.style-trigger:hover {
  background:var(--ui-control-hover); background-image:var(--ui-aero-btn-gloss);
  border-color:color-mix(in srgb, var(--vp-c-brand-1) 52%, var(--ui-edge));
  box-shadow:var(--ui-sheen), 0 6px 16px -4px color-mix(in srgb, var(--vp-c-brand-1) 28%, transparent);
  transform:translateY(-1px);
}
.style-trigger-label { min-width:4em; font:13px/1.5 var(--vp-font-family-base); text-align:left; white-space:nowrap; }
.style-miniatures { position:relative; display:block; width:28px; height:30px; flex:none; perspective:120px; }
.miniature-back,.miniature-front { position:absolute; display:block; inset:4px 3px 3px 2px; border:1px solid var(--vp-c-divider); border-radius:2px; transform-origin:50% 85%; transition:transform .2s; }
.miniature-back { background:var(--vp-c-brand-1); opacity:.55; transform:translate(3px,-2px) rotate(12deg); }
.miniature-front { display:grid; place-items:center; background:var(--preview-paper); transform:rotate(-8deg); }
.miniature-front[data-style='pixel-voyage'] { background:#1d1517; border-color:#c68a52; }
.miniature-front[data-style='grace-archive'] { background:#282820; border-color:#9c8154; }
.miniature-front[data-style='pigment'] { background:var(--pg-base, #002FA7); border-color:var(--pg-field-edge, transparent); }
.miniature-front img { width:20px; height:20px; }
.style-trigger:is(:hover,:focus-visible) .miniature-back { transform:translate(6px,-3px) rotate(19deg); }
.style-trigger:is(:hover,:focus-visible) .miniature-front { transform:translate(-2px,0) rotate(-13deg); }
.style-book {
  position:fixed; inset:calc(var(--vp-nav-height) + 16px) 24px auto auto; width:960px; max-width:calc(100vw - 32px); max-height:calc(100dvh - var(--vp-nav-height) - 32px); margin:0; padding:24px 26px 28px; overflow:auto; overscroll-behavior:contain;
  border:1px solid var(--ui-edge); border-radius:var(--ui-radius-panel);
  background:var(--ui-dialog-glass); background-image:var(--ui-aero-sheen);
  -webkit-backdrop-filter:var(--ui-aero-dialog-blur); backdrop-filter:var(--ui-aero-dialog-blur);
  color:var(--vp-c-text-1); box-shadow:var(--ui-sheen), var(--ui-shadow); white-space:normal;
}
.style-book::backdrop { background:rgb(10 20 28 / .26); -webkit-backdrop-filter:blur(6px); backdrop-filter:blur(6px); }
.style-book:focus { outline:none; }
.style-book-heading { display:flex; justify-content:space-between; align-items:flex-start; gap:16px; margin-bottom:24px; }
.style-book-heading h2 { margin:0; font:600 19px/1.5 var(--vp-font-family-base); letter-spacing:.02em; }
.style-book-heading p { margin:4px 0 0; font:12px/1.7 var(--vp-font-family-base); color:var(--vp-c-text-2); }
.style-book-close { display:grid; place-items:center; flex:none; width:36px; height:36px; margin:-6px -8px 0 0; padding:0; border:0; border-radius:50%; color:var(--vp-c-text-2); background:transparent; }
.style-book-close:hover { background:var(--vp-c-bg-soft); color:var(--vp-c-text-1); }
.style-covers { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:20px; perspective:800px; }
.style-cover { display:block; min-width:0; padding:6px 0 0; border:0; border-radius:4px; background:transparent; color:inherit; text-align:left; font-family:var(--vp-font-family-base); white-space:normal; cursor:pointer; }
.cover-scene { position:relative; display:block; height:166px; margin:0 4px 18px; overflow:hidden; isolation:isolate; border-radius:3px 8px 8px 3px; background:var(--preview-paper); box-shadow:1px 2px 0 var(--vp-c-divider),3px 4px 0 var(--vp-c-bg-soft),0 6px 12px #14223016; transform:rotate(-3deg); transform-origin:8px 85%; transition:transform .2s,box-shadow .2s; }
.cover-scene::after { content:''; position:absolute; inset:0 auto 0 7px; width:1px; background:#26364a1c; box-shadow:1px 0 #ffffff30; }
.cover-art { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; object-position:70% center; }
.style-cover[data-style='along-the-way'] .cover-art { object-position:55% 60%; }
.style-cover[data-style='along-the-way'] .cover-scene { transform:rotate(-2deg); border-radius:2px; }
.style-cover[data-style='along-the-way'] .cover-scene::before { content:''; position:absolute; inset:0; background:linear-gradient(#111a1580,transparent 60%); z-index:1; }
.style-cover[data-style='along-the-way'] .cover-brand { color:#f1eee3; z-index:2; }
.style-cover[data-style='along-the-way'] .cover-horizon { background:#f1eee3; }
.style-cover[data-style='grace-archive'] .cover-scene { background:#282820; border-radius:2px 4px 4px 2px; transform:rotate(1.5deg); }
.style-cover[data-style='grace-archive'] .cover-art { object-position:center 44%; }
.style-cover[data-style='grace-archive'] .cover-scene::before { content:''; position:absolute; z-index:1; inset:0; background:linear-gradient(0deg,#191a15e8,transparent 65%); }
.style-cover[data-style='grace-archive'] .cover-scene::after { inset:6px 7px 6px 9px; width:auto; z-index:2; border:1px solid #dbc28b8c; background:none; box-shadow:inset 3px 0 #292a2399; }
.style-cover[data-style='grace-archive'] .cover-brand { inset:auto 12px 18px; z-index:2; color:#f0dab1; font:small-caps 19px/1 Georgia,serif; letter-spacing:.09em; text-align:center; }
.style-cover[data-style='grace-archive'] .cover-horizon { display:none; }
.style-cover[data-style='paper-coast'] .cover-art { object-position:center center; }
.is-night .style-cover[data-style='paper-coast'] .cover-brand { color:#eef2fb; text-shadow:0 1px 8px #080614c0; }
.is-night .style-cover[data-style='paper-coast'] .cover-horizon { background:#72e6ec; }
.style-cover[data-style='pixel-voyage'] .cover-scene { background:#1a1316; border-radius:2px 4px 4px 2px; transform:rotate(2deg); }
.style-cover[data-style='pixel-voyage'] .cover-art { object-position:center 42%; }
.style-cover[data-style='pixel-voyage'] .cover-scene::before { content:''; position:absolute; z-index:1; inset:0; background:linear-gradient(0deg,#181113e6,transparent 62%); }
.style-cover[data-style='pixel-voyage'] .cover-scene::after { inset:6px 7px 6px 9px; width:auto; z-index:2; border:1px solid #df9b6285; background:none; box-shadow:inset 3px 0 #26191ca8; }
.style-cover[data-style='pixel-voyage'] .cover-brand { inset:auto 12px 18px; z-index:2; color:#f7dfbe; font:small-caps 19px/1 Georgia,serif; letter-spacing:.09em; text-align:center; }
.style-cover[data-style='pixel-voyage'] .cover-horizon { display:none; }
.style-cover[data-style='pigment'] .cover-scene { border-radius:2px; transform:rotate(0); box-shadow:none; border:1px solid var(--vp-c-divider); }
.style-cover[data-style='pigment'] .cover-scene::after { display:none; }
.style-cover[data-style='pigment'] .cover-art { object-position:center center; }
.style-cover[data-style='pigment'] .cover-brand { font-size:20px; top:14px; left:14px; }
.style-cover[data-style='pigment'] .cover-horizon { display:none; }
.cover-brand { position:absolute; top:18px; left:19px; color:var(--preview-ink); font:25px/1 Georgia,serif; }
.cover-horizon { position:absolute; bottom:14px; left:18px; width:24px; height:1px; background:var(--preview-ink); opacity:.5; }
.cover-caption { display:flex; flex-wrap:wrap; gap:4px 8px; align-items:center; justify-content:space-between; }
.cover-caption strong { font:600 15px/1.6 var(--vp-font-family-base); }
.cover-current { display:inline-flex; align-items:center; gap:3px; color:var(--vp-c-brand-1); font-size:10px; }
.cover-description { display:block; margin-top:4px; color:var(--vp-c-text-2); font-size:12px; line-height:1.7; }
.style-cover:is(:hover,:focus-visible) .cover-scene { transform:translateY(-5px) rotate(0); }
.style-book .style-cover:focus-visible { outline:2px solid var(--vp-c-brand-1); outline-offset:7px; }
@media(min-width:640px) and (max-width:959px) {
  .style-book { width:500px; }
  .style-covers { grid-template-columns:repeat(2,minmax(0,1fr)); gap:22px 26px; }
  .cover-scene { height:126px; margin-bottom:12px; }
}
@media(max-width:639px) {
  .style-trigger { min-height:34px; gap:5px; padding-inline:6px 8px; }
  .style-trigger-label { min-width:0; font-size:12px; }
  .style-miniatures { width:24px; height:26px; }
  .style-book { inset:auto 12px 16px; width:auto; max-width:none; max-height:calc(100dvh - 32px); padding:22px 20px 26px; }
  .style-covers { gap:18px; }
  .cover-scene { height:150px; margin-inline:2px; }
  .cover-caption strong { font-size:14px; }
  .cover-description { font-size:11px; }
  .cover-brand { left:16px; }
}
@media(max-width:479px) {
  .style-trigger { width:36px; padding:0; justify-content:center; gap:0; }
  .style-trigger-label { display:none; }
}
@media(max-width:359px) { .style-book { padding-inline:16px; } .cover-scene { height:132px; } .style-covers { gap:16px; } .cover-current { font-size:9px; } }
@media(max-width:639px) {
  .style-covers { grid-template-columns:1fr; gap:18px; }
  .style-cover { display:grid; grid-template-columns:112px minmax(0,1fr); column-gap:18px; padding:0; }
  .style-cover .cover-scene { grid-row:1 / 3; height:94px; margin:0 4px; }
  .cover-caption { align-self:end; }
  .cover-description { align-self:start; }
  .style-cover .cover-brand { top:12px; left:12px; font-size:20px; }
}
@media(prefers-reduced-motion:reduce) {
  .miniature-back,.miniature-front,.cover-scene { transition:none; }
  .style-cover:is(:hover,:focus-visible) .cover-scene { transform:none; }
}
</style>
