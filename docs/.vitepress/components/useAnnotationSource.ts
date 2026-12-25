import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch, type Ref } from 'vue'
import { isVisualPart, locateQuote, type Anchor, type Annotation, type Box, type Kind, type Position } from './annotations'
import { cropPdfBox, imageAt, pageBounds, pdfSelection } from './pdf-selection'
import { captureHtmlRegion, cropHtmlRegion, locateHtmlRegion, locateHtmlRegionEnd, regionBounds as boundsFor, revealHtmlRegion, visibleRegionBounds } from './html-selection'

type Mark = { id: string; part: number; number: number; filled: boolean; color?: string; area?: boolean; marginTop?: string; parent: HTMLElement; style: Record<string, string> }
type Point = { x: number; y: number }
export type SourceAction = 'open-mark' | 'annotate-selection' | 'locate' | 'reveal'
const bound = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
function textNodes(root: Element) {
  const nodes: Text[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode(node) {
    return node.parentElement?.closest('script,style,button,.header-anchor,.annotation-notebook') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
  } })
  while (walker.nextNode()) nodes.push(walker.currentNode as Text)
  return nodes
}
function htmlRange(a: Anchor, nodes: Text[], text: string) {
  const start = locateQuote(text, a)
  if (start < 0) return
  const range = document.createRange()
  let offset = 0, began = false
  for (const node of nodes) {
    const end = offset + node.length
    if (!began && start < end) { range.setStart(node, start - offset); began = true }
    if (began && start + a.quote.length <= end) { range.setEnd(node, start + a.quote.length - offset); return range }
    offset = end
  }
}
export function useAnnotationSource(options: {
  editable: () => boolean; kind: Kind; target: () => HTMLElement | undefined; annotations: Ref<Annotation[]>; active: Ref<string>
  panel: Ref<HTMLElement | undefined>; showing: () => boolean
  onMark: (id: string, part: number) => void; onComment: (anchor: Anchor) => void; notice: (message: string) => void
}) {
  const { target, kind } = options
  const marks = shallowRef<Mark[]>([]), missing = shallowRef<string[]>([])
  const selection = shallowRef<Anchor>(), toolPoint = shallowRef<Point & { bottom: number }>()
  const visualRects = shallowRef<DOMRect[]>([])
  let selectedTextRange: Range | undefined
  let selectionFrame = 0
  let collapseTimer: ReturnType<typeof setTimeout> | undefined
  let direct = false, suppressClick = false, consumedEnter = false
  const boxMode = ref(false), sourceImages = shallowRef(new Map<string,string>()), connector = ref('')
  const scroller = () => target()?.closest<HTMLElement>('.pdf-scroll')
  const pageAt = (page: number) => target()?.querySelector<HTMLElement>('.page[data-page-number="' + page + '"]')
  let observer: MutationObserver | undefined, resize: ResizeObserver | undefined, anchorResize: ResizeObserver | undefined, cardResize: ResizeObserver | undefined
  let geometryFrame = 0, layoutFrame = 0, mounted = false, selecting = false
  let partIndex = 0, observedCard: HTMLElement | undefined
  let geometrySnapshots: Array<{ el: Element; left: number; top: number; width: number; height: number }> = []
  const rendered = new Map<number,number>()
  const imageStamps = new Map<string,{ id:string; anchor:Anchor; stamp:string }>()
  const ranges = new Map<Anchor, Range>()
  let articleIndex: { root:Element; nodes:Text[]; text:string; offsets:Map<Node,number> } | undefined
  let drag: {
    root: HTMLElement; id: number; start: Point; clientX: number; clientY: number
    manual: boolean; active: boolean; previews: Map<HTMLElement, HTMLElement>; scrollFrame: number
  } | undefined

  function indexedArticle(root:Element) {
    if (articleIndex?.root === root) return articleIndex
    const nodes = textNodes(root), offsets = new Map<Node,number>()
    let offset = 0
    for (const node of nodes) { offsets.set(node,offset); offset += node.length }
    articleIndex = { root, nodes, offsets, text:nodes.map(n => n.data).join('') }
    return articleIndex
  }
  function rangeOffset(range: Range, start: boolean, index: ReturnType<typeof indexedArticle>) {
    const node = start ? range.startContainer : range.endContainer
    const offset = index.offsets.get(node)
    if (offset !== undefined) return offset + (start ? range.startOffset : range.endOffset)
    // Select-all and native handles at paragraph edges can end between DOM
    // children. Locate the next indexed text node at that element boundary.
    const boundary = range.cloneRange()
    boundary.collapse(start)
    let left = 0, right = index.nodes.length
    while (left < right) {
      const mid = (left + right) >>> 1
      if (boundary.comparePoint(index.nodes[mid], 0) < 0) left = mid + 1
      else right = mid
    }
    return index.offsets.get(index.nodes[left]) ?? index.text.length
  }
  function rects(a: Anchor) {
    if (kind === 'pdf') {
      const bounds = new Map<number,DOMRect>()
      return a.boxes.map(b => {
        if (!bounds.has(b.page)) {
          const page = pageAt(b.page)
          if (page) bounds.set(b.page,pageBounds(page))
        }
        const p = bounds.get(b.page)
        return p && boundsFor(b,p)
      })
    }
    const root = target()
    if (!root) return []
    if (a.region) {
      const el = locateHtmlRegion(root,a.region), box = el && visibleRegionBounds(el,a.region,root)
      return box ? [box] : []
    }
    const cached = (a === selection.value && selectedTextRange) || ranges.get(a)
    if (cached) return Array.from(cached.getClientRects())
    const {nodes,text} = indexedArticle(root)
    return Array.from(htmlRange(a,nodes,text)?.getClientRects() ?? [])
  }
  function visibleArea() {
    const r = scroller()?.getBoundingClientRect()
    const viewport = window.visualViewport
    const left = viewport?.offsetLeft ?? 0, top = viewport?.offsetTop ?? 0
    const right = left + (viewport?.width ?? innerWidth), bottom = top + (viewport?.height ?? innerHeight)
    const panel = kind === 'html' && options.showing() ? options.panel.value?.getBoundingClientRect() : undefined
    const panelTop = panel && panel.left <= left + 1 && panel.right >= right - 1 ? panel.top : bottom
    return { left: Math.max(left, r?.left ?? left), top: Math.max(top, r?.top ?? top),
      right: Math.min(right, r?.right ?? right), bottom: Math.min(bottom, panelTop, r?.bottom ?? bottom) }
  }
  function rebuild() {
    if (!mounted || geometryFrame) return
    geometryFrame = requestAnimationFrame(() => {
      geometryFrame = 0
      const root = target(), result: Mark[] = [], lost: string[] = []
      if (!root) return
      ranges.clear()
      const parents = new Map<number, HTMLElement>()
      const nextBadgeY = new Map<number, number>()
      const article = kind === 'html' && options.annotations.value.length ? indexedArticle(root) : undefined
      const trackedAnchors = kind === 'html' && options.annotations.value.length ? new Set<Element>([root]) : undefined
      for (const [i, n] of options.annotations.value.entries()) {
        const base = { id: n.id, number: i + 1, filled: n.highlighted, color: n.highlightColor }
        if (kind === 'pdf') {
          n.anchor.boxes.forEach((b, part) => {
            let parent = parents.get(b.page)
            if (!parent) {
              const page = pageAt(b.page)
              if (!page) return
              parent = page.querySelector<HTMLElement>(':scope > .notebook-marks') ?? undefined
              if (!parent) { parent = document.createElement('div'); parent.className = 'notebook-marks'; page.append(parent) }
              parents.set(b.page,parent)
            }
            const area = isVisualPart(n.anchor,b)
            let marginTop: string | undefined
            if (part === 0 && !area && parent.clientHeight) {
              // Annotations are in reading order. Leave space for notes on the same line.
              const y = Math.max(b.y, nextBadgeY.get(b.page) ?? 0)
              marginTop = y*100+'%'
              nextBadgeY.set(b.page,y+18/parent.clientHeight)
            }
            result.push({ ...base, part, parent, area, marginTop, style: { left: b.x*100+'%', top: b.y*100+'%', width: b.w*100+'%', height: b.h*100+'%' } })
          })
          if (options.showing()) updateImages(n)
        } else if (n.anchor.region) {
          const region = n.anchor.region, el = locateHtmlRegion(root,region)
          if (!el) { lost.push(n.id); continue }
          trackedAnchors?.add(el)
          const endEl = locateHtmlRegionEnd(root, region)
          if (endEl) trackedAnchors?.add(endEl)
          const r = visibleRegionBounds(el,region,root)
          if (r) result.push({ ...base, part:0, area:true, parent:document.body,
            style: { left:r.x+scrollX+'px', top:r.y+scrollY+'px', width:r.width+'px', height:r.height+'px' } })
          if (options.showing()) updateHtmlImage(n,el)
        } else {
          const range = article && htmlRange(n.anchor, article.nodes, article.text)
          if (!range) { lost.push(n.id); continue }
          ranges.set(n.anchor,range)
          Array.from(range.getClientRects()).forEach((r, part) => {
            if (r.width && r.height) result.push({ ...base, part, parent: document.body,
              style: { left: r.x+scrollX+'px', top: r.y+scrollY+'px', width: r.width+'px', height: r.height+'px' } })
          })
        }
      }
      marks.value = result; missing.value = lost
      if (kind === 'html') {
        anchorResize?.disconnect()
        if (trackedAnchors && trackedAnchors.size) {
          geometrySnapshots = Array.from(trackedAnchors, el => {
            const r = el.getBoundingClientRect()
            return { el, left: r.left + scrollX, top: r.top + scrollY, width: r.width, height: r.height }
          })
          anchorResize = new ResizeObserver(rebuild)
          for (const el of trackedAnchors) {
            if (el !== root) anchorResize.observe(el)
          }
        } else {
          geometrySnapshots = []
        }
      }
      const anchors = new Map(options.annotations.value.map(n => [n.id,n.anchor]))
      for (const [id,v] of imageStamps) {
        if (anchors.get(v.id) !== v.anchor) {
          imageStamps.delete(id)
          const next = new Map(sourceImages.value); next.delete(id); sourceImages.value=next
        }
      }
      nextTick(layout)
    })
  }

  function ownedRange() {
    const root = target(), sel = window.getSelection()
    if (!root || !sel?.rangeCount || sel.isCollapsed) return
    const range = sel.getRangeAt(0)
    if (root.contains(range.startContainer) && root.contains(range.endContainer)) return range
  }
  function capture() {
    if (!options.editable()) return
    const root = target(), range = ownedRange()
    if (!mounted || !root || !range || selecting || boxMode.value) return
    const quote = window.getSelection()!.toString().trim()
    resetSelection()
    if (quote.length > 50000) { options.notice('选文超过 5 万字，请分段批注。'); return }
    if (kind === 'pdf') {
      const anchor = pdfSelection(range, root, quote)
      if (!anchor) return
      if (anchor.boxes.length > 1000) { options.notice('选区过长，请分段批注。'); return }
      selection.value = anchor
    } else {
      const index = indexedArticle(root), text = index.text
      let start = rangeOffset(range,true,index)
      const raw = text.slice(start,rangeOffset(range,false,index)), exact = raw.trim()
      if (!exact) return
      start += raw.length - raw.trimStart().length
      selectedTextRange = range.cloneRange()
      selection.value = { quote: exact, boxes: [], start, prefix: text.slice(Math.max(0,start-40),start), suffix: text.slice(start+exact.length,start+exact.length+40) }
    }
    updateLayout()
  }
  function resetSelection() {
    clearTimeout(collapseTimer)
    selectedTextRange = undefined
    direct = false; selection.value = undefined; toolPoint.value = undefined; visualRects.value = []
  }
  function clearSelection() {
    if (ownedRange()) window.getSelection()?.removeAllRanges()
    resetSelection()
  }
  function selectVisual(box: Box | Box[]) {
    clearSelection()
    scroller()?.focus({preventScroll:true})
    direct = true; selection.value = {quote:'',boxes:Array.isArray(box) ? box : [box]}
    updateLayout()
  }
  function updateImages(n: Annotation, pageNumber?: number) {
    n.anchor.boxes.forEach((b,part) => {
      if (isVisualPart(n.anchor,b) && (!pageNumber || pageNumber === b.page)) updateImage(n,b,part)
    })
  }
  function updateImage(n: Annotation, b:Box, part:number) {
    const key=n.id+':'+part, page=pageAt(b.page), canvas=page?.querySelector<HTMLCanvasElement>('.canvasWrapper canvas')
    if (!page || !canvas?.width || !canvas.height) return
    const stamp = [rendered.get(b.page),canvas.width,canvas.height].join('/')
    const old=imageStamps.get(key)
    if (old?.anchor === n.anchor && old.stamp === stamp) return
    if (!old && imageStamps.size >= 48 && options.active.value !== n.id) return
    try {
      const img = cropPdfBox(page,b,800,400)
      if (img) rememberImage(n,key,stamp,img)
    } catch { /* The saved page coordinates can still open the source. */ }
  }
  function updateHtmlImage(n: Annotation, el: Element) {
    if (!(el instanceof HTMLImageElement) || !n.anchor.region) return
    const key=n.id+':0', stamp=el.currentSrc
    const old=imageStamps.get(key)
    if (old?.anchor === n.anchor && old.stamp === stamp) return
    if (!old && imageStamps.size >= 48 && options.active.value !== n.id) return
    try {
      const image = cropHtmlRegion(el,n.anchor.region,800,400)
      if (image) rememberImage(n,key,stamp,image)
    } catch { /* Cross-origin images still have a saved selection. */ }
  }
  function rememberImage(n: Annotation, key: string, stamp: string, image: HTMLCanvasElement) {
    const data = image.toDataURL()
    const next = new Map(sourceImages.value)
    if (!next.has(key) && next.size >= 48) {
      const first=next.keys().next().value!
      imageStamps.delete(first); next.delete(first)
    }
    next.set(key,data); imageStamps.set(key,{id:n.id,anchor:n.anchor,stamp}); sourceImages.value=next
  }
  function hasGeometryDrift() {
    if (kind !== 'html' || !geometrySnapshots.length) return false
    for (const snap of geometrySnapshots) {
      if (!snap.el.isConnected) return true
      const r = snap.el.getBoundingClientRect()
      if (Math.abs(r.left + scrollX - snap.left) > 0.5 ||
          Math.abs(r.top + scrollY - snap.top) > 0.5 ||
          Math.abs(r.width - snap.width) > 0.5 ||
          Math.abs(r.height - snap.height) > 0.5) return true
    }
    return false
  }
  function updateLayout() {
    const view = visibleArea()
    const visible = (r?: DOMRect): r is DOMRect => !!r && r.bottom > view.top && r.top < view.bottom && r.right > view.left && r.left < view.right
    if (selection.value) {
      const selected = selection.value, parts = rects(selected), r = parts.find(visible)
      visualRects.value = parts.flatMap((part,i) => {
        if (!visible(part) || !selected.boxes[i]?.content) return []
        const x=Math.max(view.left,part.left), y=Math.max(view.top,part.top)
        return [new DOMRect(x,y,Math.min(view.right,part.right)-x,Math.min(view.bottom,part.bottom)-y)]
      })
      toolPoint.value = r ? { x: bound(r.x+r.width/2, view.left, view.right), y: Math.max(r.top, view.top), bottom: Math.min(r.bottom,view.bottom) } : undefined
    }
    connector.value = ''
    const panel = options.panel.value
    if (!options.showing() || !panel) return
    const n = options.annotations.value.find(n => n.id === options.active.value)
    const card = n && panel.querySelector<HTMLElement>('[data-note-id="' + n.id + '"]')
    if (card !== observedCard) {
      cardResize?.disconnect(); observedCard = card || undefined
      if (card) { cardResize = new ResizeObserver(layout); cardResize.observe(card) }
    }
    if (!n || !card) return
    const rectList = rects(n.anchor)
    const index = visible(rectList[partIndex]) ? partIndex : rectList.findIndex(visible)
    const r = rectList[index]
    if (!r) return
    if (kind === 'pdf') updateImages(n)
    // A connector from a text run crosses the rest of the printed line.
    if (n.anchor.quote && !n.anchor.boxes[index]?.content) return
    const list = card.closest('.notebook-list')!.getBoundingClientRect(), edge = card.getBoundingClientRect()
    const label = card.querySelector('.note-location')!.getBoundingClientRect()
    const x1 = bound(r.right,view.left,view.right-2), y1 = (Math.max(view.top,r.top)+Math.min(view.bottom,r.bottom))/2
    const x2 = edge.left, y2 = label.y + label.height/2
    if (x2 <= x1+2 || y2 < Math.max(list.top,0) || y2 > Math.min(list.bottom,innerHeight) ||
        (kind === 'pdf' && panel.getBoundingClientRect().top >= view.bottom-1)) return
    const bend = (x2-x1)/2
    connector.value = 'M '+x1+' '+y1+' C '+(x1+bend)+' '+y1+' '+(x2-bend)+' '+y2+' '+x2+' '+y2
  }
  // Scrolling never moves anchors in document coordinates, so checking for
  // drift on every scroll frame only forced extra layouts on phones. Check once
  // the page has been still briefly; observers handle size changes directly.
  let driftTimer: ReturnType<typeof setTimeout> | undefined
  function scheduleDriftCheck() {
    if (kind !== 'html') return
    clearTimeout(driftTimer)
    driftTimer = setTimeout(() => { if (mounted && hasGeometryDrift()) rebuild() }, 180)
  }
  function layout() {
    if (mounted && !layoutFrame) layoutFrame = requestAnimationFrame(() => { layoutFrame = 0; updateLayout() })
    scheduleDriftCheck()
  }
  function pageRendered(page: number) {
    rendered.set(page,(rendered.get(page) ?? 0)+1)
    if (options.showing()) {
      for (const n of options.annotations.value) updateImages(n,page)
      layout()
    }
  }
  let focusRun = 0
  function readingBand(view: ReturnType<typeof visibleArea>) {
    const root = target()
    const toolbar = root?.closest('.VPDoc')?.querySelector('.reader-navigation')
    const nav = document.querySelector('.VPNav')
    const toolbarRect = toolbar && getComputedStyle(toolbar).position === 'sticky' ? toolbar.getBoundingClientRect() : null
    let top = Math.max(view.top, nav?.getBoundingClientRect().bottom ?? 0)
    if (toolbarRect && toolbarRect.top <= top + 1) top = Math.max(top, toolbarRect.bottom)
    return top
  }
  async function focusSource(n: Annotation, part: number, action: SourceAction) {
    const run = ++focusRun
    partIndex = part
    const panel = options.panel.value
    const sheet = !!panel && getComputedStyle(panel).containerName === 'notebook-sheet'
    await nextTick(); await frame(); await frame()
    // Let the bottom sheet settle at its new height before measuring what it covers.
    if (sheet && action !== 'locate') await new Promise(resolve => setTimeout(resolve, 320))
    if (!mounted || !options.showing() || run !== focusRun || options.active.value !== n.id) return
    const root = target()
    if (root && n.anchor.region) {
      const element = locateHtmlRegion(root,n.anchor.region)
      if (element) {
        revealHtmlRegion(element,n.anchor.region,root)
        rebuild()
      }
    }
    const scroll = scroller()
    if (scroll) {
      const reader = scroll.closest<HTMLElement>('.pdf-reader')!
      const bounds = reader.getBoundingClientRect(), viewport = window.visualViewport
      const top = viewport?.offsetTop ?? 0
      if (bounds.bottom < top + 80 || bounds.top > top + (viewport?.height ?? innerHeight)) reader.scrollIntoView({ block: 'nearest' })
    }
    const r = rects(n.anchor)[part]
    if (!r) return
    const view = visibleArea()
    const top = readingBand(view)
    if (top >= view.bottom) return
    const visibleHeight = Math.min(r.bottom, view.bottom) - Math.max(r.top, top)
    if (action === 'annotate-selection' && visibleHeight >= Math.min(r.height,view.bottom-top) - 1 && r.left >= view.left && r.right <= view.right) {
      layout()
      return
    }
    // On a phone, a tapped mark, a fresh selection or a note opened for writing
    // stays where the reader left it. Scroll only by the distance needed to
    // bring it out from under the sheet or the toolbars.
    if ((sheet && action !== 'locate') || action === 'reveal') {
      const gap = 12, band = view.bottom - top - gap * 2
      let delta = 0
      if (r.height >= band) {
        // Taller than the free band: make sure its start is readable.
        if (r.top > view.bottom - gap * 3 || r.bottom < top + gap * 3) delta = r.top - (top + gap)
      } else if (r.bottom > view.bottom - gap) delta = r.bottom - (view.bottom - gap)
      else if (r.top < top + gap) delta = r.top - (top + gap)
      if (Math.abs(delta) >= 1) {
        const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
        if (scroll) scroll.scrollBy({ top: delta, behavior })
        else window.scrollBy({ top: delta, behavior })
      }
      layout()
      return
    }
    const readingLine = top + Math.max(0, view.bottom-top-r.height)*.42
    if (scroll) {
      scroll.scrollBy({ left:r.x-view.left-(view.right-view.left-r.width)/2, top:r.y-readingLine, behavior:'instant' })
    } else {
      window.scrollBy({ top: r.y-readingLine, behavior:'instant' })
    }
    layout()
  }
  // Save the page point at a fixed reading line, including horizontal pan at custom zoom.
  function readingPosition(): Position | undefined {
    const scroll = scroller()
    if (!scroll) return
    const v = scroll.getBoundingClientRect(), x = v.left+scroll.clientWidth*.5, y = v.top+scroll.clientHeight*.2
    const pages = target()!.querySelectorAll<HTMLElement>('.page')
    for (const page of pages) {
      const p = pageBounds(page)
      if (p.bottom >= y && p.height) return { page: Number(page.dataset.pageNumber), x: bound((x-p.x)/p.width,0,1), y: bound((y-p.y)/p.height,0,1) }
    }
  }
  function goToPosition(pos: Position) {
    const page = pageAt(pos.page), scroll = scroller()
    if (!page || !scroll) return
    const p = pageBounds(page), v = scroll.getBoundingClientRect()
    scroll.scrollBy({ left: p.x+p.width*pos.x-v.x-scroll.clientWidth*.5, top: p.y+p.height*pos.y-v.y-scroll.clientHeight*.2, behavior:'instant' })
  }
  function point(clientX: number, clientY: number, p: DOMRect): Point {
    return { x: bound((clientX-p.x)/p.width,0,1), y: bound((clientY-p.y)/p.height,0,1) }
  }
  function htmlDragBox(d: NonNullable<typeof drag>) {
    const bounds = d.root.getBoundingClientRect()
    const end = point(d.clientX, d.clientY, bounds)
    return { x: Math.min(d.start.x,end.x), y: Math.min(d.start.y,end.y), w: Math.abs(d.start.x-end.x), h: Math.abs(d.start.y-end.y), bounds }
  }
  function pdfDragRect(d: NonNullable<typeof drag>) {
    const r = d.root.getBoundingClientRect()
    const sx = r.left + d.start.x, sy = r.top + d.start.y
    return new DOMRect(Math.min(sx,d.clientX), Math.min(sy,d.clientY), Math.abs(d.clientX-sx), Math.abs(d.clientY-sy))
  }
  function pdfDragBoxes(root: HTMLElement, rect: DOMRect) {
    const items: { page: HTMLElement; box: Box }[] = []
    for (const page of root.querySelectorAll<HTMLElement>('.page')) {
      const p = pageBounds(page)
      if (!p.width || !p.height) continue
      const left = Math.max(rect.left,p.left), top = Math.max(rect.top,p.top)
      const right = Math.min(rect.right,p.right), bottom = Math.min(rect.bottom,p.bottom)
      if (right - left <= 4 || bottom - top <= 4) continue
      items.push({
        page,
        box: { page: Number(page.dataset.pageNumber), x: (left-p.x)/p.width, y: (top-p.y)/p.height, w: (right-left)/p.width, h: (bottom-top)/p.height }
      })
    }
    return items
  }
  function syncPreview(parent: HTMLElement, b: { x: number; y: number; w: number; h: number }) {
    let preview = drag!.previews.get(parent)
    if (!preview) {
      preview = document.createElement('div')
      preview.className = 'annotation-drag'
      parent.append(preview)
      drag!.previews.set(parent, preview)
    }
    Object.assign(preview.style, { left:b.x*100+'%', top:b.y*100+'%', width:b.w*100+'%', height:b.h*100+'%' })
  }
  function renderDrag() {
    if (!drag) return
    if (kind === 'html') {
      const b = htmlDragBox(drag)
      if (!drag.active) {
        if (b.w*b.bounds.width < 4 && b.h*b.bounds.height < 4) return
        drag.active = true
        try { drag.root.setPointerCapture(drag.id) } catch {}
      }
      syncPreview(drag.root, b)
      return
    }
    const rect = pdfDragRect(drag)
    if (!drag.active) {
      if (rect.width < 4 && rect.height < 4) return
      drag.active = true
      try { drag.root.setPointerCapture(drag.id) } catch {}
    }
    const items = pdfDragBoxes(drag.root, rect)
    const activePages = new Set(items.map(i => i.page))
    for (const [page, preview] of drag.previews) {
      if (!activePages.has(page)) { preview.remove(); drag.previews.delete(page) }
    }
    for (const { page, box } of items) syncPreview(page, box)
  }
  function dragScrollDelta(d: NonNullable<typeof drag>) {
    const view = kind === 'pdf' ? scroller()?.getBoundingClientRect() : visibleArea()
    if (!view) return { dx: 0, dy: 0 }
    const top = kind === 'html' ? Math.max(view.top, 64) : view.top
    const { left, right, bottom } = view
    const edge = 56, maxSpeed = 18
    const speed = (dist: number) => Math.ceil(maxSpeed * Math.min(1, Math.max(0, (edge - dist) / edge)))
    let dx = 0, dy = 0
    if (d.clientY < top + edge) dy = -speed(d.clientY - top)
    else if (d.clientY > bottom - edge) dy = speed(bottom - d.clientY)
    if (d.clientX < left + edge) dx = -speed(d.clientX - left)
    else if (d.clientX > right - edge) dx = speed(right - d.clientX)
    return { dx, dy }
  }
  function stepDragScroll() {
    if (!drag?.active) { if (drag) drag.scrollFrame = 0; return }
    const { dx, dy } = dragScrollDelta(drag)
    if (!dx && !dy) { drag.scrollFrame = 0; return }
    const scroll = kind === 'pdf' ? scroller() : undefined
    if (scroll) scroll.scrollBy(dx, dy)
    else window.scrollBy(dx, dy)
    renderDrag()
    drag.scrollFrame = requestAnimationFrame(stepDragScroll)
  }
  function ensureDragScroll() {
    if (!drag?.active || drag.scrollFrame) return
    const { dx, dy } = dragScrollDelta(drag)
    if (dx || dy) drag.scrollFrame = requestAnimationFrame(stepDragScroll)
  }
  function down(e: PointerEvent) {
    if (!options.editable()) return
    const el = e.target as Element
    if (el.closest('.selection-actions') || !e.isPrimary || e.button !== 0) return
    suppressClick = false
    const root = target()
    const manual = boxMode.value
    const pdfSurface = kind === 'pdf' && manual && !!root && !!el.closest('.pdf-scroll')
    const htmlSurface = kind === 'html' && manual && !!root &&
      !el.closest('.annotation-notebook,.reader-navigation,.reader-toc,.selection-actions,.notebook-toast,.VPNav') &&
      !!el.closest('.VPDoc,.VPContent')
    selecting = !!root?.contains(el) || htmlSurface || pdfSurface
    // Let the browser move its native touch handles. Clearing the range here
    // would dismiss both the handles and the actions before the drag finishes.
    const nativeTouch = e.pointerType === 'touch' && selecting && !boxMode.value
    clearTimeout(collapseTimer)
    if (!e.shiftKey && !nativeTouch) clearSelection()
    const onPage = kind === 'pdf' ? el.closest<HTMLElement>('.page') : undefined
    if (!selecting || !root || (kind === 'pdf' ? (!onPage && !manual) : !manual)) return
    if (!manual && (e.pointerType === 'touch' || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey ||
        el.closest('a,button,input,textarea,select,[contenteditable=true],.textLayer span:not(.markedContent)'))) return
    e.preventDefault()
    if (manual) e.stopPropagation()
    const bounds = root.getBoundingClientRect()
    const start = kind === 'pdf' ? { x: e.clientX - bounds.left, y: e.clientY - bounds.top } : point(e.clientX, e.clientY, bounds)
    drag = { root, id:e.pointerId, start, clientX:e.clientX, clientY:e.clientY, manual, active:false, previews:new Map(), scrollFrame:0 }
  }
  function move(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return
    drag.clientX = e.clientX
    drag.clientY = e.clientY
    renderDrag()
    ensureDragScroll()
  }
  function cancelDrag() {
    selecting = false
    if (!drag) return
    cancelAnimationFrame(drag.scrollFrame)
    if (drag.root.hasPointerCapture(drag.id)) drag.root.releasePointerCapture(drag.id)
    for (const preview of drag.previews.values()) preview.remove()
    drag = undefined
  }
  function up(e: PointerEvent) {
    selecting = false
    if (drag && e.pointerId === drag.id) {
      drag.clientX = e.clientX
      drag.clientY = e.clientY
      const root = drag.root, manual = drag.manual, hadPreview = drag.active
      const htmlBox = kind === 'html' ? htmlDragBox(drag) : undefined
      const boxes = kind === 'pdf' ? pdfDragBoxes(root, pdfDragRect(drag)).map(i => i.box) : []
      suppressClick = manual || hadPreview
      cancelDrag()
      if (manual) boxMode.value = false
      if (htmlBox && htmlBox.w*htmlBox.bounds.width > 4 && htmlBox.h*htmlBox.bounds.height > 4) {
        const { element: source, region } = captureHtmlRegion(root,boundsFor(htmlBox,htmlBox.bounds))
        let start = 0
        for (const node of textNodes(root)) {
          if (source.contains(node) || (source.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)) break
          start += node.length
        }
        options.onComment({quote:'',boxes:[],start,region})
      } else if (boxes.length) {
        if (manual) options.onComment({quote:'',boxes})
        else selectVisual(boxes.map(b => ({...b,content:'region' as const})))
      }
      return
    }
    if (target()?.contains(e.target as Node)) selectionChanged()
  }
  function selectionChanged() {
    if (!options.editable() || selecting || drag || selectionFrame) return
    selectionFrame = requestAnimationFrame(() => {
      selectionFrame = 0
      if (selecting || drag) return
      // The desktop custom-color inputs may take focus and collapse the range.
      if (selection.value && document.activeElement?.closest('.selection-actions')) return
      clearTimeout(collapseTimer)
      if (ownedRange()) { capture(); return }
      if (!selection.value || (direct && window.getSelection()?.isCollapsed)) return
      // Mobile browsers briefly report a collapsed range between handle updates.
      collapseTimer = setTimeout(() => {
        if (!selecting && !ownedRange() && !document.activeElement?.closest('.selection-actions')) resetSelection()
      }, 140)
    })
  }
  function pointerCancelled() {
    cancelDrag()
    selectionChanged()
  }
  function click(e: MouseEvent) {
    if (!target()?.contains(e.target as Node)) return
    if (suppressClick) { suppressClick=false; e.preventDefault(); e.stopPropagation(); return }
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || boxMode.value || !window.getSelection()?.isCollapsed) return
    if ((e.target as Element).closest('button')) return
    // The text layer receives pointer events, so dragging from an existing highlight still selects text.
    const area = kind === 'pdf' ? (e.target as Element).closest('.page') : document.body
    if (!area) return
    for (const mark of Array.from(area.querySelectorAll<HTMLElement>('.annotation-mark.is-filled')).reverse()) {
      const r = mark.getBoundingClientRect()
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
        e.preventDefault(); e.stopPropagation()
        options.onMark(mark.dataset.markId!,Number(mark.dataset.part)); return
      }
    }
    if (options.editable() && kind === 'pdf' && area instanceof HTMLElement) {
      const box = imageAt(e.target as Element,area,e.clientX,e.clientY)
      if (box) selectVisual(box)
    }
  }
  function keydown(e: KeyboardEvent) {
    if (!options.editable()) return
    const el = e.target instanceof Element ? e.target : null
    if (e.key === 'Tab' && !e.shiftKey && selection.value && toolPoint.value &&
        (el === document.body || el === scroller() || (el && target()?.contains(el)))) {
      const button = document.querySelector<HTMLButtonElement>('.selection-actions button')
      if (button) { e.preventDefault(); button.focus({preventScroll:true}); return }
    }
    if (e.key === 'Escape' && (boxMode.value || selection.value)) {
      if (el?.closest('.selection-actions .highlight-color-picker')) return
      e.preventDefault(); e.stopPropagation(); cancelDrag(); boxMode.value = false; clearSelection()
      return
    }
    if ((e.key === 'b' || e.key === 'B') && !e.defaultPrevented && !e.isComposing && e.keyCode !== 229 &&
        !e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      if (el?.closest('input,textarea,select,[role=textbox]') ||
          (el instanceof HTMLElement && el.isContentEditable) ||
          document.querySelector('dialog[open]')) return
      e.preventDefault(); e.stopPropagation()
      boxMode.value = !boxMode.value
      return
    }
    if (e.key !== 'Enter' || e.defaultPrevented || e.isComposing || e.keyCode === 229 ||
        e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    if (e.repeat && consumedEnter) { e.preventDefault(); return }
    if (e.repeat || boxMode.value || selecting) return
    if (el?.closest('input,textarea,select,button,a[href],summary,[role=textbox],[role=button]') ||
        (el instanceof HTMLElement && el.isContentEditable)) return
    if (el && el !== document.body && el !== document.documentElement && el !== scroller() && !target()?.contains(el)) return
    if (!direct) {
      if (!ownedRange()) return
      capture()
    }
    if (!selection.value) return
    e.preventDefault(); e.stopPropagation(); consumedEnter = true
    options.onComment(selection.value)
  }
  function keyup(e: KeyboardEvent) {
    if (e.key === 'Enter') consumedEnter = false
  }
  function bind() {
    observer?.disconnect(); resize?.disconnect(); anchorResize?.disconnect()
    articleIndex = undefined; geometrySnapshots = []
    const root = target()
    if (!root) return
    observer = new MutationObserver(changes => {
      if (kind === 'html') {
        articleIndex = undefined
        rebuild()
      } else if (changes.some(c => Array.from(c.removedNodes).some(n => n instanceof Element && n.matches('.notebook-marks')) ||
        Array.from(c.addedNodes).some(n => n instanceof Element && !n.closest('.notebook-marks,.annotation-drag')))) rebuild()
    })
    observer.observe(root, { childList:true, subtree:true, characterData:kind==='html' })
    resize = new ResizeObserver(rebuild); resize.observe(root)
    if (kind === 'html') {
      resize.observe(document.body)
      resize.observe(document.documentElement)
    }
    rebuild()
  }
  watch(options.annotations, rebuild)
  watch(options.target, bind)
  watch(options.active, () => nextTick(layout))
  watch(options.showing, shown => nextTick(shown ? rebuild : layout))
  const boxClass = kind === 'html' ? 'annotation-html-box-mode' : 'annotation-box-mode'
  const boxSurface = () => kind === 'html' ? target()?.closest<HTMLElement>('.VPDoc,.VPContent') : undefined
  watch(boxMode, v => {
    target()?.classList.toggle(boxClass,v)
    boxSurface()?.classList.toggle('annotation-html-box-surface',v)
    if (v) clearSelection()
    else cancelDrag()
  })
  function scrollChanged(event: Event) {
    if (drag?.active) renderDrag()
    if (!drag?.active && !selection.value && !options.showing() && !options.annotations.value.length) return
    if (kind === 'html' && event.target instanceof Element && target()?.contains(event.target)) rebuild()
    else layout()
  }
  function sourceLoaded(event: Event) {
    if (event.target instanceof HTMLImageElement) rebuild()
  }
  function motionSettled(event: Event) {
    if (kind !== 'html' || !marks.value.length) return
    const root = target(), node = event.target
    if (root && node instanceof Element && (root.contains(node) || node.contains(root))) rebuild()
  }
  let events: AbortController
  onMounted(() => {
    mounted=true; bind(); events=new AbortController()
    const listener = { signal:events.signal, capture:true }
    const passiveListener = { signal:events.signal, capture:true, passive:true }
    document.addEventListener('pointerdown',down,listener); document.addEventListener('pointermove',move,passiveListener)
    document.addEventListener('pointerup',up,listener); document.addEventListener('pointercancel',pointerCancelled,listener)
    document.addEventListener('selectionchange',selectionChanged,{ signal:events.signal })
    document.addEventListener('click',click,listener)
    document.addEventListener('keydown',keydown,listener)
    document.addEventListener('keyup',keyup,listener)
    window.addEventListener('scroll',scrollChanged,passiveListener); window.addEventListener('resize',rebuild,{ signal:events.signal })
    if (kind === 'html') {
      document.addEventListener('load',sourceLoaded,listener)
      document.addEventListener('transitionend',motionSettled,{ signal:events.signal })
      document.addEventListener('animationend',motionSettled,{ signal:events.signal })
      document.fonts?.addEventListener?.('loadingdone',rebuild,{ signal:events.signal })
    }
    window.visualViewport?.addEventListener('resize', layout, { signal:events.signal })
    window.visualViewport?.addEventListener('scroll', layout, { signal:events.signal })
    document.fonts.ready.then(rebuild)
  })
  onBeforeUnmount(() => {
    mounted=false; events?.abort(); observer?.disconnect(); resize?.disconnect(); anchorResize?.disconnect(); cardResize?.disconnect()
    clearTimeout(driftTimer)
    geometrySnapshots = []
    clearTimeout(collapseTimer); cancelAnimationFrame(selectionFrame)
    cancelAnimationFrame(geometryFrame); cancelAnimationFrame(layoutFrame); cancelDrag()
    target()?.classList.remove(boxClass)
    boxSurface()?.classList.remove('annotation-html-box-surface')
    target()?.querySelectorAll('.notebook-marks').forEach(el => el.remove())
  })
  return { marks, missing, selection, visualRects, toolPoint, clearSelection, boxMode, connector, sourceImages, layout, pageRendered, focusSource, readingPosition, goToPosition }
}
