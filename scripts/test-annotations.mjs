import test from 'node:test'
import assert from 'node:assert/strict'
import { notebookViewport } from '../docs/.vitepress/components/notebook-viewport.ts'
import { validateNotes, locateQuote, markdownNotes } from '../docs/.vitepress/components/annotations.ts'
const note = { id:'test-1',document:'pdf:abc',kind:'pdf',quote:'原文',body:'笔记',boxes:[{page:1,x:.1,y:.2,w:.3,h:.1}],created:'2026-11-18T00:00:00Z',updated:'2026-11-18T00:00:00Z' }
test('the mobile sheet ignores elastic offsets and keeps genuine keyboard panning', () => {
  for (const offsetTop of [-65, 0, 36]) {
    assert.deepEqual(notebookViewport(844, {height:844, offsetTop}), {top:0, height:844, inset:0})
  }
  assert.deepEqual(notebookViewport(844, {height:478, offsetTop:36}), {top:36, height:478, inset:330})
  assert.deepEqual(notebookViewport(844, {height:820, offsetTop:36}), {top:24, height:820, inset:0})
})
test('a PDF sheet stays within the reader when the keyboard is dismissed', () => {
  assert.deepEqual(notebookViewport(844, {height:478, offsetTop:36}, 780), {top:36, height:478, inset:266})
  assert.deepEqual(notebookViewport(844, {height:844, offsetTop:0}, 780), {top:0, height:780, inset:0})
})
test('backup validates identity, geometry and format before importing',()=>{
 assert.equal(validateNotes({version:1,notes:[note]},'pdf:abc','pdf').length,1)
 for(const bad of [{...note,document:'pdf:other'}, {...note,boxes:[{page:1,x:.9,y:0,w:.5,h:1}]}, {...note,updated:'invalid'}, {...note,body:3}]) assert.throws(()=>validateNotes({version:1,notes:[bad]},'pdf:abc','pdf'))
 assert.throws(()=>validateNotes({version:2,notes:[note]},'pdf:abc','pdf'))
})
test('HTML anchors recover after edits but refuse ambiguous passages',()=>{
 const n={...note,quote:'目标',prefix:'前文',suffix:'后文'}
 assert.equal(locateQuote('新增前文目标后文',n),4)
 assert.equal(locateQuote('目标以及目标',{...n,prefix:'',suffix:''}),-1)
 assert.equal(locateQuote('文本已经删除',n),-1)
})
test('markdown preserves multiline quotes and excludes tombstones',()=>{
 const out=markdownNotes([{...note,quote:'甲\n乙'}, {...note,id:'deleted',body:'已删除内容',deleted:true}],'标题')
 assert.match(out,/> 甲\n> 乙/);assert.match(out,/第 1 页/);assert.ok(!out.includes('已删除内容'))
})
import { renderNoteMarkdown } from '../docs/.vitepress/components/note-markdown.ts'
test('notes render Markdown and inline/display LaTeX while leaving code literal',()=>{
 const source = '# 标题\n\n**重点**，$x^2$\n\n$$\n\\frac{a}{b}\n$$\n\n- 列表\n\n|甲|乙|\n|-|-|\n|1|2|\n\n```tex\n$x$\n```'
 const out=renderNoteMarkdown(source)
 assert.match(out,/<h1>标题<\/h1>/);assert.match(out,/<strong>重点<\/strong>/)
 assert.match(out,/class="katex"/);assert.match(out,/katex-display/);assert.match(out,/<table>/)
 assert.match(out,/<code class="language-tex">\$x\$/)
 assert.match(renderNoteMarkdown(String.raw`行内 \(a+b\)`),/class="katex"/)
 assert.match(renderNoteMarkdown(String.raw`\[a+b\]`),/katex-display/)
})
test('imported Markdown cannot create scripts or trusted TeX commands',()=>{
 const out=renderNoteMarkdown('<img src=x onerror=alert(1)>\n\n[x](javascript:alert(1))\n\n$\\href{javascript:alert(1)}{x}$')
 assert.ok(!out.includes('<img'));assert.ok(!out.includes('href="javascript:'))
 assert.match(out,/&lt;img/)
 assert.match(renderNoteMarkdown('$\\notACommand{x}$'),/note-math-error/)
 assert.match(renderNoteMarkdown('![说明](https://example.org/a.png)'),/>图片：说明<\/a>/)
})

import { anchorLabel, fromLegacy, isHighlightColor, isVisualPart, jsonBackup, markdownBackup, parseBackup } from '../docs/.vitepress/components/annotations.ts'
import { NotebookStore } from '../docs/.vitepress/components/notebook-store.ts'

function memoryStorage() {
  const data = new Map()
  return {
    failWrites:false,
    get length() { return data.size },
    getItem(key) { return data.get(key) ?? null },
    key(i) { return [...data.keys()][i] ?? null },
    removeItem(key) { data.delete(key) },
    setItem(key,value) { if (this.failWrites) throw Error('storage unavailable'); data.set(key,value) }
  }
}
const paper = fromLegacy({...note,id:'paper',quote:'',boxes:[]})
const highlight = fromLegacy({...note,body:''})
const bookmark = {id:'bookmark',type:'bookmark',created:note.created,updated:note.updated,position:{page:2,x:.45,y:.74}}
test('custom highlight colors survive local writes and JSON backups while old notes keep the theme default', () => {
  const colored = { ...highlight, highlightColor: '#A1b2C3', highlighted: false }
  const disk = memoryStorage(), session = memoryStorage()
  const open = () => new NotebookStore(note.document, 'pdf', () => disk, () => session)
  const book = open()
  book.edit(colored)
  assert.equal(book.records.get(colored.id).highlightColor, '#a1b2c3')
  assert.equal(book.flush(), true)
  const reopened = open()
  reopened.load()
  assert.equal(reopened.records.get(colored.id).highlightColor, '#a1b2c3')

  const backup = JSON.parse(jsonBackup([colored], note.document, 'pdf', '论文'))
  assert.equal(backup.entries[0].highlightColor, '#a1b2c3')
  const [restored] = parseBackup(backup, note.document, 'pdf')
  assert.equal(restored.highlightColor, '#a1b2c3')
  assert.equal(restored.highlighted, false)
  assert.equal(isHighlightColor('#000000'), true)
  assert.equal(isHighlightColor('#FFFFFF'), true)
  for (const value of [null, '', 'red', '#abc', '#12345g', '#123456ff', '#123456\n', 11]) {
    assert.equal(isHighlightColor(value), false)
    assert.throws(() => parseBackup({ ...backup, entries: [{ ...highlight, highlightColor: value }] }, note.document, 'pdf'))
  }
  for (const old of [
    { version: 1, notes: [note] },
    { ...backup, entries: [highlight] },
    { ...backup, entries: [{ ...colored, highlightColor: undefined }] }
  ]) {
    const [entry] = parseBackup(old, note.document, 'pdf')
    assert.equal(entry.highlightColor, undefined)
    assert.ok(!jsonBackup([entry], note.document, 'pdf', '论文').includes('highlightColor'))
  }
})
test('HTML region backups preserve local coordinates and an element anchor',()=>{
  const document='html:papers/deepseek-r1/index.md'
  const region={path:[3,1],fingerprint:'img|图1',label:'架构图',x:.15,y:.2,w:.3,h:.4}
  const entry={...highlight,anchor:{quote:'',boxes:[],start:60,region}}
  const [restored]=parseBackup(JSON.parse(jsonBackup([entry],document,'html','论文')),document,'html')
  assert.deepEqual(restored.anchor,entry.anchor)
  assert.match(markdownBackup([restored],'论文'),/框选区域[\s\S]*架构图/)
  for (const invalid of [{...region,path:[-1]}, {...region,fingerprint:''}, {...region,x:.9}]) {
    const bad={...entry,anchor:{...entry.anchor,region:invalid}}
    assert.throws(()=>parseBackup(JSON.parse(jsonBackup([bad],document,'html','论文')),document,'html'))
  }
  assert.throws(()=>parseBackup(JSON.parse(jsonBackup([entry],note.document,'pdf','论文')),note.document,'pdf'))
  const spanRegion={...region,endPath:[3,4],endFingerprint:'p|12|第二段|第二段',endY:.45,x:0,y:.2,w:1,h:.8}
  const spanEntry={...highlight,anchor:{quote:'',boxes:[],start:60,region:spanRegion}}
  const [restoredSpan]=parseBackup(JSON.parse(jsonBackup([spanEntry],document,'html','论文')),document,'html')
  assert.deepEqual(restoredSpan.anchor,spanEntry.anchor)
  for (const invalid of [{...region,endPath:[3,4]}, {...region,endFingerprint:'p|1|a|a'}, {...spanRegion,endPath:[-1]}, {...region,endY:.5}, {...spanRegion,endY:0}, {...spanRegion,endY:1.1}]) {
    const bad={...entry,anchor:{...entry.anchor,region:invalid}}
    assert.throws(()=>parseBackup(JSON.parse(jsonBackup([bad],document,'html','论文')),document,'html'))
  }
})
test('direct image, canvas and mixed selections retain their visual parts through a backup',()=>{
  const text=note.boxes[0], image={...text,page:2,content:'image'}, region={...text,content:'region'}
  for (const [quote,boxes,label] of [
    ['', [image], '图像'], ['', [region], '局部选区'], ['图注', [text,image], '图文选区'], ['', [text], '框选区域']
  ]) {
    const a={...highlight,anchor:{quote,boxes}}
    const [restored]=parseBackup(JSON.parse(jsonBackup([a],note.document,'pdf','论文')),note.document,'pdf')
    assert.deepEqual(restored.anchor,a.anchor)
    assert.equal(anchorLabel(restored.anchor),label)
    assert.equal(restored.anchor.boxes.filter(b=>isVisualPart(restored.anchor,b)).length,1)
    assert.ok(markdownBackup([restored],'论文').includes(label))
  }
  const bad={...highlight,anchor:{quote:'',boxes:[{...image,content:'unsupported'}]}}
  assert.throws(()=>parseBackup({version:2,document:note.document,kind:'pdf',entries:[bad]},note.document,'pdf'))
})
test('both backup versions preserve distinct paper notes, annotations, bookmarks and document identity',()=>{
  const legacy = parseBackup({version:1,document:note.document,notes:[note,{...note,id:'paper',quote:'',boxes:[]}]},note.document,'pdf')
  assert.equal(legacy[0].type,'annotation'); assert.equal(legacy[0].comment,'笔记'); assert.equal(legacy[1].type,'paper')
  assert.equal(highlight.comment,null); assert.equal(highlight.highlighted,true)
  const entries = [paper,{...highlight,highlighted:false,comment:'只有批注',favorite:true},bookmark]
  const parsed = parseBackup(JSON.parse(jsonBackup(entries,note.document,'pdf','论文')),note.document,'pdf')
  assert.deepEqual(JSON.parse(JSON.stringify(parsed)),JSON.parse(JSON.stringify(entries)))
  const md = markdownBackup(parsed,'论文')
  for (const text of ['整篇笔记','> 原文','只有批注','已收藏','页内 74%']) assert.ok(md.includes(text))
  for (const invalid of [
    {version:1,document:'pdf:other',notes:[]},
    {version:2,document:'pdf:other',kind:'pdf',entries:[]},
    {version:2,document:note.document,kind:'pdf',entries:[paper,{...bookmark,position:{page:0,x:0,y:0}}]},
    {version:2,document:note.document,kind:'pdf',entries:[{...highlight,anchor:{quote:'x',boxes:[]}}]}
  ]) assert.throws(()=>parseBackup(invalid,note.document,'pdf'))
})
test('edits are journaled before the delayed write and recover on reload, including after failure and retry',()=>{
  const disk=memoryStorage(), session=memoryStorage()
  const open=()=>new NotebookStore(note.document,'pdf',()=>disk,()=>session)
  const a=open(); a.edit(paper)
  assert.equal(a.state,'saving'); assert.equal(session.length,1); assert.equal(disk.length,0)
  const b=open(); b.load()
  assert.equal(b.state,'saved'); assert.equal(b.records.get('paper').body,'笔记'); assert.equal(session.length,0)
  disk.failWrites=true; b.edit({...paper,body:'待恢复'}); assert.equal(b.flush(),false); assert.equal(b.state,'failed')
  const c=open(); c.load(); assert.equal(c.records.get('paper').body,'待恢复'); assert.equal(c.pending.size,1)
  disk.failWrites=false; c.load(); assert.equal(c.state,'saved'); assert.equal(c.pending.size,0); assert.equal(session.length,0)
  const d=open(); d.load(); assert.equal(d.records.get('paper').body,'待恢复')
})
test('old storage survives migration and stale backups, storage events and imports keep newer records and deletions',()=>{
  const disk=memoryStorage(), session=memoryStorage()
  const a=new NotebookStore(note.document,'pdf',()=>disk,()=>session)
  disk.setItem(a.legacy+note.id,JSON.stringify(note)); a.load()
  const n=a.records.get(note.id); assert.equal(n.comment,'笔记')
  a.edit({...n,highlighted:false}); a.flush()
  a.edit({...a.records.get(n.id),deleted:true}); a.flush()
  assert.equal(a.stage([n]),0); assert.equal(a.records.get(n.id).deleted,true)
  const b=new NotebookStore(note.document,'pdf',()=>disk,()=>session); b.load()
  assert.equal(b.records.size,1); assert.equal(b.records.get(n.id).deleted,true); assert.ok(disk.getItem(a.legacy+n.id))
  b.edit(paper); b.receive(b.prefix+n.id,JSON.stringify(n)); assert.equal(b.pending.size,1); assert.ok(b.records.get(n.id).deleted)
  assert.equal(b.stage([bookmark]),1); b.flush(); assert.equal(b.records.get('bookmark').position.y,.74)
})
test('session storage failure falls back to an immediate durable write and one bad key does not hide other notes',()=>{
  const disk=memoryStorage(), session=memoryStorage(); session.failWrites=true
  const a=new NotebookStore(note.document,'pdf',()=>disk,()=>session)
  a.edit(paper); assert.equal(a.state,'saved'); assert.equal(disk.length,1)
  disk.setItem(a.prefix+'broken','{'); a.load()
  assert.equal(a.readError,true); assert.equal(a.records.get('paper').body,'笔记'); assert.equal(disk.getItem(a.prefix+'broken'),'{')
})


test('two tabs converge even when changes to the same record have identical timestamps',()=>{
  const disk=memoryStorage()
  const open=()=>{const session=memoryStorage();return new NotebookStore(note.document,'pdf',()=>disk,()=>session)}
  const a=open(), b=open()
  const first={...paper,body:'甲',revision:'10000000-0000-4000-8000-000000000000'}
  const second={...paper,body:'乙',revision:'20000000-0000-4000-8000-000000000000'}
  a.stage([first]); b.stage([second]); b.flush(); a.flush()
  assert.equal(a.records.get('paper').body,'乙')
  const key=a.prefix+paper.id
  disk.setItem(key,JSON.stringify(first)); b.receive(key,disk.getItem(key))
  assert.equal(JSON.parse(disk.getItem(key)).body,'乙')
  const reopened=open();reopened.load();assert.equal(reopened.records.get('paper').body,'乙')
})

import { captureHtmlRegion, locateHtmlRegion, locateHtmlRegionEnd, visibleRegionBounds } from '../docs/.vitepress/components/html-selection.ts'
test('HTML region capture anchors loosely-boxed paragraphs, cards, images, and multi-block spans without drifting to section',()=>{
  const makeRect = (x,y,w,h) => ({ x, y, left:x, top:y, width:w, height:h, right:x+w, bottom:y+h })
  const prevImg = globalThis.HTMLImageElement
  const prevRect = globalThis.DOMRect
  const prevWalk = globalThis.document
  const prevNodeFilter = globalThis.NodeFilter
  const prevNode = globalThis.Node
  class MockImage {}
  globalThis.HTMLImageElement = MockImage
  try {
    globalThis.DOMRect = class MockDOMRect {
      constructor(x=0, y=0, w=0, h=0) {
        this.x=x; this.y=y; this.left=x; this.top=y; this.width=w; this.height=h; this.right=x+w; this.bottom=y+h
      }
    }
    globalThis.Node = { DOCUMENT_POSITION_FOLLOWING: 4 }
    globalThis.NodeFilter = { SHOW_ELEMENT: 1 }
    globalThis.document = {
      createTreeWalker(rootEl) {
        const list = []
        const walk = n => { for (const c of n.children) { list.push(c); walk(c) } }
        walk(rootEl)
        return {
          currentNode: null,
          nextNode() {
            const idx = list.indexOf(this.currentNode)
            const next = idx >= 0 ? list[idx+1] : list[0]
            this.currentNode = next ?? null
            return this.currentNode
          },
          nextSibling() {
            const cur = this.currentNode
            if (!cur?.parentElement) return null
            const siblings = cur.parentElement.children
            const next = siblings[siblings.indexOf(cur)+1] ?? null
            if (next) this.currentNode = next
            return next
          },
          parentNode() {
            const p = this.currentNode?.parentElement ?? null
            if (p) this.currentNode = p
            return p
          }
        }
      }
    }
    const makeEl = (localName, rect, text='', extra={}) => {
      const el = Object.assign(localName==='img' ? new MockImage() : {}, {
        localName, textContent:text, children:[], parentElement:null, ...extra,
        getBoundingClientRect: () => rect,
        getAttribute: name => extra.attrs?.[name] ?? null,
        closest(sel) {
          const parts = sel.split(',').map(s => s.trim())
          for (let cur = this; cur; cur = cur.parentElement) {
            if (parts.includes(cur.localName)) return cur
          }
          return null
        },
        compareDocumentPosition(other) {
          const order = []
          const walk = n => { order.push(n); for (const c of n.children) walk(c) }
          let top = this; while (top.parentElement) top = top.parentElement
          walk(top)
          return order.indexOf(this) < order.indexOf(other) ? 4 : 0
        },
        contains(other) {
          for (let cur = other; cur; cur = cur.parentElement) if (cur === this) return true
          return false
        },
        querySelectorAll(sel) {
          const tags = new Set(sel.split(',').map(s => s.trim()))
          const out = []
          const walk = node => {
            for (const c of node.children) {
              if (tags.has(c.localName)) out.push(c)
              walk(c)
            }
          }
          walk(this)
          return out
        }
      })
      return el
    }
    const append = (parent, ...kids) => { for (const k of kids) { k.parentElement = parent; parent.children.push(k) } }
    const root = makeEl('div', makeRect(0, 0, 800, 2000))
    const section = makeEl('section', makeRect(0, 0, 800, 1200))
    const card = makeEl('div', makeRect(40, 100, 320, 180), '右图绿线：10 轮重复即见顶')
    const p1 = makeEl('p', makeRect(40, 320, 720, 120), '真正拉开现代 0.5B-3B 模型代差的，是专用精筛/合成语料与 WSD 退火阶段的耦合。')
    const math = makeEl('mjx-container', makeRect(40, 450, 720, 50), 'L(C,M)=E')
    const p2 = makeEl('p', makeRect(40, 510, 720, 120), 'C4 实测拟合 η=0.121，仅由 aM^η 支付边际算力折损，tokens 语料池。')
    const inlineMath = makeEl('math', makeRect(180, 530, 40, 20), 'aM^η')
    append(p2, inlineMath)
    const img = makeEl('img', makeRect(40, 660, 720, 400), '', { alt:'缩放曲线', attrs:{ src:'/fig1.png' } })
    const closedDetails = makeEl('details', makeRect(40, 20, 720, 40), '展开文献', { open: false })
    const hiddenPill = makeEl('div', makeRect(40, 325, 340, 110), '隐藏在折叠 details 里的文献卡片')
    append(closedDetails, hiddenPill)
    append(root, closedDetails, section)
    append(section, card, p1, math, p2, img)

    // 1. Loose drag around a paragraph (12px outside on all sides) snaps to <p>, not <section> or hidden <details> child.
    const looseP = captureHtmlRegion(root, makeRect(28, 308, 744, 144))
    assert.equal(looseP.element, p1)
    assert.deepEqual(looseP.region.path, [1, 1])
    assert.deepEqual({ x:looseP.region.x, y:looseP.region.y, w:looseP.region.w, h:looseP.region.h }, { x:0, y:0, w:1, h:1 })
    assert.equal(locateHtmlRegion(root, looseP.region), p1)

    // 1b. Partial drag inside a single paragraph preserves exact vertical y/h (no outward vertical snap).
    const partialP = captureHtmlRegion(root, makeRect(50, 350, 700, 60))
    assert.equal(partialP.element, p1)
    assert.equal(partialP.region.x, 0)
    assert.equal(partialP.region.w, 1)
    assert.ok(Math.abs(partialP.region.y - 0.25) < 1e-6 && Math.abs(partialP.region.h - 0.5) < 1e-6)

    // 2. Loose drag around a card <div> snaps to the card <div>, not <section>.
    const looseCard = captureHtmlRegion(root, makeRect(32, 92, 336, 196))
    assert.equal(looseCard.element, card)
    assert.deepEqual(looseCard.region.path, [1, 0])
    assert.equal(locateHtmlRegion(root, looseCard.region), card)

    // 3. Sub-region inside an <img> keeps exact proportional coordinates on <img>.
    const subImg = captureHtmlRegion(root, makeRect(220, 760, 360, 200))
    assert.equal(subImg.element, img)
    assert.deepEqual(subImg.region.path, [1, 4])
    assert.ok(Math.abs(subImg.region.x - 0.25) < 1e-6 && Math.abs(subImg.region.y - 0.25) < 1e-6)
    assert.ok(Math.abs(subImg.region.w - 0.5) < 1e-6 && Math.abs(subImg.region.h - 0.5) < 1e-6)

    // 4. Multi-block drag crossing formula (bottom 30% of p1 -> math -> top 40% of p2)
    //    anchors strictly to [p1, p2] with exact y/endY endpoints and full-width horizontal standardization.
    const selCrossing = makeRect(60, 404, 680, 154) // top=404 (70% of p1), bottom=558 (40% of p2)
    const multi = captureHtmlRegion(root, selCrossing)
    assert.equal(multi.element, p1)
    assert.deepEqual(multi.region.path, [1, 1])
    assert.deepEqual(multi.region.endPath, [1, 3])
    assert.ok(Math.abs(multi.region.y - 0.7) < 1e-6)
    assert.ok(Math.abs(multi.region.endY - 0.4) < 1e-6)
    assert.equal(multi.region.x, 0)
    assert.equal(multi.region.w, 1)
    const rendered = visibleRegionBounds(p1, multi.region, root)
    assert.ok(rendered && Math.abs(rendered.top - selCrossing.top) < 0.5 && Math.abs(rendered.bottom - selCrossing.bottom) < 0.5)
    assert.equal(locateHtmlRegion(root, multi.region), p1)
    assert.equal(locateHtmlRegionEnd(root, multi.region), p2)

    // 5. An annotation anchored inside a closed <details> stays hidden instead of floating over text below.
    assert.equal(visibleRegionBounds(hiddenPill, { path:[0,0], fingerprint:'div|15|隐藏在折叠 details 里的文献卡片|隐藏在折叠 details 里的文献卡片', label:'', x:0, y:0, w:1, h:1 }, root), undefined)
  } finally {
    globalThis.HTMLImageElement = prevImg
    globalThis.DOMRect = prevRect
    globalThis.document = prevWalk
    globalThis.NodeFilter = prevNodeFilter
    globalThis.Node = prevNode
  }
})
