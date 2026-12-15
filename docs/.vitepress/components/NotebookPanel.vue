<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import NoteCard, { type CardAction, type CardMode } from './NoteCard.vue'
import NotebookSheetHandle from './NotebookSheetHandle.vue'
import ReaderIcon from './ReaderIcon.vue'
import type { Annotation, Bookmark, Entry, Kind, PaperNote } from './annotations'
type Section = Entry['type']
const props = defineProps<{ shown:boolean; kind:Kind; annotations:Annotation[]; papers:PaperNote[]; bookmarks:Bookmark[]; active:string
  author:boolean; boxMode?:boolean; status:string; conflict:boolean; localCount:number; images:Map<string,string>; missing:string[]; canUndo:boolean }>()
const section = defineModel<Section>('section',{required:true})
const emit = defineEmits<{ close:[]; toggleBox:[]; retry:[]; login:[]; logout:[]; importLocal:[]; resolve:[]; backup:[format:'json'|'md']; import:[file:File]; undo:[]
  addPaper:[]; addBookmark:[]; bookmark:[entry:Bookmark]; remove:[entry:Entry]; body:[entry:Annotation|PaperNote,body:string]
  action:[entry:Annotation|PaperNote,name:CardAction,part?:number]; color:[entry:Annotation,color:string|undefined]; layout:[] }>()
const panel = ref<HTMLElement>(), file = ref<HTMLInputElement>(), backup = ref<HTMLDetailsElement>()
const editing = ref(''), mode = ref<CardMode>('read'), sort = ref('position'), favorites = ref(false)
const expanded = ref(false)
let browsingExpanded = false
const editedNote = computed(() => {
  if (!editing.value) return
  const entries=section.value==='paper' ? props.papers : props.annotations
  return entries.find(n => n.id===editing.value)
})
const numbers = computed(() => new Map(props.annotations.map((n,i) => [n.id,i+1])))
const order = computed(() => {
  const list = props.annotations.filter(n => !favorites.value || n.favorite)
  if (sort.value==='time') list.sort((a,b) => Date.parse(b.created)-Date.parse(a.created) || a.id.localeCompare(b.id))
  return list
})
const tabs = computed(() => [
  { key:'annotation' as const, label:'原文批注', short:'批注', count:props.annotations.length },
  { key:'paper' as const, label:'整篇笔记', short:'笔记', count:props.papers.length },
  ...(props.kind==='pdf'?[{ key:'bookmark' as const, label:'页面书签', short:'书签', count:props.bookmarks.length }]:[])
])
const idleStatus = computed(() => !props.conflict && !props.canUndo && (props.status === '已同步' || props.status === '公开批注 · 只读'))

function setMode(id:string, value:CardMode) {
  if (value==='edit' && mode.value==='read') {
    browsingExpanded=expanded.value
    // Writing keeps the half-height sheet so the passage stays visible above it.
    // Only very short viewports (landscape phones) need the tall editor.
    if (isBottomSheet()) expanded.value=window.innerHeight < 560
  } else if (value==='read' && mode.value==='edit') expanded.value=browsingExpanded
  editing.value=value==='read'?'':id
  mode.value=value
  nextTick(() => emit('layout'))
}
function isBottomSheet() {
  const host=panel.value?.parentElement
  return host && getComputedStyle(host).containerName==='notebook-sheet'
}
function locateEdited() {
  const note=editedNote.value
  if (!note) return
  setMode('','read')
  expanded.value=false
  emit('action',note,'locate')
}
async function finishEditing() {
  const card=panel.value?.querySelector<HTMLElement>('.note-card.is-editing')
  setMode('','read')
  await nextTick()
  const button=card?.querySelector<HTMLButtonElement>(isBottomSheet() ? '.sheet-inline-edit' : '.edit-note') ?? card?.querySelector<HTMLButtonElement>('.edit-note')
  if (!button) return
  button.focus({preventScroll:true})
  // Other cards return to the list when the compact editor closes.
  const list=card?.closest<HTMLElement>('.notebook-list')
  if (list && isBottomSheet()) {
    const bounds=button.getBoundingClientRect(), view=list.getBoundingClientRect()
    if (bounds.top<view.top) list.scrollTop+=bounds.top-view.top
    else if (bounds.bottom>view.bottom) list.scrollTop+=bounds.bottom-view.bottom
  }
}
async function reveal(n:Annotation|PaperNote, edit:boolean) {
  section.value=n.type
  if (n.type==='annotation' && !n.favorite) favorites.value=false
  if (edit) setMode(n.id,'edit')
  else if (editing.value!==n.id) setMode('','read')
  await nextTick()
  const card=panel.value?.querySelector<HTMLElement>('[data-note-id="'+n.id+'"]')
  const list=card?.closest<HTMLElement>('.notebook-list')
  if (card && list) {
    const field=edit ? card.querySelector('textarea') : null
    field?.focus({preventScroll:true})
    const row=card.getBoundingClientRect(), view=list.getBoundingClientRect()
    const sheet=isBottomSheet()
    let {top,bottom}=row
    if (field && row.height > view.height) {
      const start=sheet ? field : (field.labels?.[0] ?? field)
      top=start.getBoundingClientRect().top
      bottom=field.getBoundingClientRect().bottom
    }
    if (sheet) {
      // Scroll only the notebook list, by the shortest distance needed. A long
      // card that already fills the view stays at the reader's current line.
      const start=top-view.top, end=bottom-view.bottom
      if (start<0 && end<0) list.scrollTop+=Math.max(start,end)
      else if (start>0 && end>0) list.scrollTop+=Math.min(start,end)
    } else if (top < view.top+5 || bottom > view.bottom-5) list.scrollTop+=top-view.top-6
  }
  emit('layout')
}
function pickFile(e:Event) {
  const input=e.target as HTMLInputElement
  if (input.files?.[0]) emit('import',input.files[0])
  input.value=''
}
function backupAction(action:'json'|'md'|'import'|'retry') {
  if (backup.value) backup.value.open=false
  if (action==='import') file.value?.click()
  else if (action==='retry') emit('retry')
  else emit('backup',action)
}
function outside(e:Event) {
  for (const menu of panel.value?.querySelectorAll<HTMLDetailsElement>('details.notebook-menu[open]') ?? []) {
    if (!menu.contains(e.target as Node)) menu.open=false
  }
}
function escape(e:KeyboardEvent) {
  if (e.key!=='Escape' || e.isComposing || e.keyCode===229) return
  const menu=panel.value?.querySelector<HTMLDetailsElement>('.notebook-menu[open]')
  if (menu) { e.stopPropagation(); menu.open=false; menu.querySelector('summary')?.focus() }
  else if (editing.value) {
    e.stopPropagation()
    finishEditing()
  } else if (props.kind === 'html') {
    e.stopPropagation()
    emit('close')
  }
}
watch(section,() => { nextTick(() => emit('layout')) })
watch(() => props.shown, shown => {
  if (!shown) {
    expanded.value=false
    panel.value?.querySelectorAll<HTMLDetailsElement>('details[open]').forEach(menu => menu.open=false)
  }
})
onMounted(() => document.addEventListener('pointerdown',outside))
onBeforeUnmount(() => document.removeEventListener('pointerdown',outside))
defineExpose({reveal, finish:() => setMode('','read'), collapse:() => { expanded.value=false }})
</script>
<template>
  <aside ref="panel" class="notebook-panel" :class="{'is-writing':editedNote,'is-expanded':expanded}" :inert="!shown" :aria-hidden="!shown" aria-label="阅读笔记" @keydown="escape">
    <NotebookSheetHandle v-model:expanded="expanded" @close="emit('close')" />
    <header class="notebook-head" :class="{'has-sheet-tabs': author && !editedNote}">
      <strong class="notebook-title">{{author ? (editedNote ? (editedNote.type==='paper' ? '编辑笔记' : '编辑批注') : (section==='annotation' ? '页边批注' : '我的笔记')) : '作者批注'}}</strong>
      <nav v-if="author && !editedNote" class="sheet-tabs" aria-label="笔记分类">
        <button v-for="tab in tabs" :key="tab.key" type="button" :aria-label="tab.label+(tab.count?' '+tab.count:'')" :aria-pressed="section===tab.key" @click="section=tab.key;setMode('','read')"><span class="tab-long" aria-hidden="true">{{tab.label}}</span><span class="tab-short" aria-hidden="true">{{tab.short}}</span><span v-if="tab.count" class="tab-count" aria-hidden="true">{{tab.count}}</span></button>
      </nav>
      <template v-if="editedNote">
        <button v-if="editedNote.type==='annotation'" class="sheet-edit-action" @click="locateEdited">定位原文</button>
      </template>
      <template v-else>
        <template v-if="section==='annotation' && annotations.length">
          <button type="button" class="sheet-inline-control sheet-sort-toggle" :title="sort==='position'?'按创建时间排序':'按原文位置排序'" @click="sort=sort==='position'?'time':'position'">{{sort==='position'?(kind==='pdf'?'按页码':'按位置'):'按时间'}}</button>
          <button v-if="author" type="button" class="sheet-inline-control sheet-fav-toggle" :aria-pressed="favorites" aria-label="只看收藏" title="只看收藏" @click="favorites=!favorites"><ReaderIcon name="star" /></button>
        </template>
        <button v-else-if="author && section==='paper'" type="button" class="sheet-inline-control sheet-add-btn" title="写整篇笔记" @click="emit('addPaper')"><ReaderIcon name="plus" /><span>新建</span></button>
        <button v-else-if="author && kind==='pdf' && section==='bookmark'" type="button" class="sheet-inline-control sheet-add-btn" title="标记当前阅读位置" @click="emit('addBookmark')"><ReaderIcon name="bookmark" /><span>书签</span></button>
      </template>
      <button v-if="!author" class="notebook-login" title="使用首选网易邮箱或备用邮箱接收验证码" @click="emit('login')">作者登录</button>
      <button v-if="author && kind==='html'" class="notebook-box" :aria-pressed="boxMode" aria-label="框选批注" title="框选批注 (B)" @click="emit('toggleBox')"><ReaderIcon name="box" /></button>
      <details v-if="author" ref="backup" class="notebook-menu"><summary title="更多与导出" aria-label="更多与导出"><ReaderIcon name="more" /></summary>
        <div class="menu-items"><button class="sheet-only-item" @click="backupAction('retry')">刷新同步（{{status}}）</button><button @click="backupAction('json')">导出 JSON 备份</button><button @click="backupAction('md')">导出 Markdown</button><button @click="backupAction('import')">导入笔记备份</button><button @click="emit('logout')">退出登录</button></div>
      </details>
      <input ref="file" type="file" accept=".json,application/json" hidden @change="pickFile" />
      <button type="button" class="sheet-expand-btn" :aria-expanded="expanded" :aria-label="expanded ? '缩小批注面板' : '展开批注面板'" :title="expanded ? '缩小批注面板' : '展开批注面板'" @click="expanded=!expanded"><ReaderIcon name="previous" /></button>
      <button class="notebook-close" title="收起笔记" aria-label="收起笔记" @click="emit('close')"><ReaderIcon name="close" /></button>
    </header>
    <div v-if="author && localCount" class="notebook-filters notebook-local-import"><button @click="emit('importLocal')">导入本篇 {{localCount}} 条本机笔记为私有</button></div>
    <nav v-if="author" class="notebook-tabs" aria-label="笔记分类">
      <button v-for="tab in tabs" :key="tab.key" :aria-pressed="section===tab.key" @click="section=tab.key;setMode('','read')">{{tab.label}}<span v-if="tab.count">{{tab.count}}</span></button>
    </nav>
    <div v-show="section==='annotation'" class="notebook-section">
      <div v-if="annotations.length" class="notebook-filters">
        <div class="notebook-sort" role="group" aria-label="批注排序">
          <button type="button" :aria-pressed="sort==='position'" @click="sort='position'">{{kind==='pdf'?'按页码':'按原文位置'}}</button>
          <button type="button" :aria-pressed="sort==='time'" @click="sort='time'">按创建时间</button>
        </div>
        <button v-if="author" :aria-pressed="favorites" @click="favorites=!favorites"><ReaderIcon name="star" />只看收藏</button>
      </div>
      <div class="notebook-list">
        <p v-if="!order.length" class="notebook-empty">{{!author?'暂无公开批注。':favorites?'暂无收藏的选文。':kind==='pdf'?'选中文字或图像后，点「批注」开始记录。':'选中原文后，点「批注」开始记录。'}}</p>
        <NoteCard :author="author" v-for="n in order" :key="n.id" :note="n" :number="numbers.get(n.id)!" :mode="editing===n.id?mode:'read'" :active="active===n.id" :images="images" :show-time="sort==='time'" :missing="missing.includes(n.id)"
          @action="(name,part)=>emit('action',n,name,part)" @mode="finishEditing" @body="emit('body',n,$event)"
          @color="emit('color',n,$event)" @layout="emit('layout')" />
      </div>
    </div>
    <div v-if="author" v-show="section==='paper'" class="notebook-section">
      <div class="notebook-filters"><button @click="emit('addPaper')"><ReaderIcon name="plus" />写整篇笔记</button></div>
      <div class="notebook-list">
        <p v-if="!papers.length" class="notebook-empty">在这里记录对整篇文档的理解。</p>
        <NoteCard :author="author" v-for="n in papers" :key="n.id" :note="n" :number="0" :mode="editing===n.id?mode:'read'" :active="active===n.id"
          @action="emit('action',n,$event)" @mode="finishEditing" @body="emit('body',n,$event)" />
      </div>
    </div>
    <div v-if="author && kind==='pdf'" v-show="section==='bookmark'" class="notebook-section">
      <div class="notebook-filters"><button @click="emit('addBookmark')"><ReaderIcon name="bookmark" />标记当前阅读位置</button></div>
      <div class="notebook-list">
        <p v-if="!bookmarks.length" class="notebook-empty">书签会记住页码和页内的阅读位置。</p>
        <div v-for="n in bookmarks" :key="n.id" class="bookmark-row">
          <button @click="emit('bookmark',n)"><ReaderIcon name="bookmark" /><strong>第 {{n.position.page}} 页</strong><small>页内 {{Math.round(n.position.y*100)}}%</small></button>
          <button aria-label="删除书签" title="删除书签" @click="emit('remove',n)"><ReaderIcon name="close" /></button>
        </div>
      </div>
    </div>
    <footer class="notebook-save" :class="{'is-idle': idleStatus}" role="status">
      <span>{{status}}</span>
      <button @click="emit('retry')">刷新</button><button v-if="author && conflict" @click="emit('resolve')">保留云端版本，将本机编辑另存为私有副本</button>
      <button v-if="author && canUndo" class="undo-note" @click="emit('undo')">撤销删除</button>
    </footer>
  </aside>
</template>
