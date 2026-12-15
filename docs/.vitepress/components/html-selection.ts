import type { HtmlRegion, RegionRect } from './annotations'

const visualTargets = 'img,svg,canvas,video,table,pre'
const atomicTargets = 'img,svg,canvas,video,table,pre,figure,p,li,blockquote,h1,h2,h3,h4,h5,h6,dt,dd,figcaption,summary,.math-block,.katex-display,mjx-container[display="true"],article,aside,details,div'
const locateTargets = atomicTargets + ',mjx-container,math,section,[id]'
const ignoredSelector = 'button,.notebook-marks,.annotation-mark,.annotation-drag,.math-copy-btn,.katex-mathml,.math-inline,sup,sub'
const inlineHostSelector = 'p,li,blockquote,h1,h2,h3,h4,h5,h6,dt,dd,figcaption,summary,mjx-container'

function fingerprint(el: Element) {
  const content = el instanceof HTMLImageElement
    ? (el.getAttribute('src') ?? '') + ' ' + el.alt
    : (el.textContent ?? '').replace(/\s+/g, ' ').trim()
  return [el.localName, content.length, content.slice(0, 160), content.slice(-110)].join('|')
}

function isHidden(el: Element) {
  for (let node: Element | null = el; node; node = node.parentElement) {
    const parent = node.parentElement
    if (parent && parent.localName === 'details' && !(parent as HTMLDetailsElement).open && node.localName !== 'summary') {
      return true
    }
  }
  const check = (el as Element & { checkVisibility?: (opts?: { contentVisibilityAuto?: boolean; visibilityProperty?: boolean }) => boolean }).checkVisibility
  if (typeof check === 'function' && !check.call(el, { contentVisibilityAuto: false, visibilityProperty: true })) {
    return true
  }
  return false
}

function isIgnored(el: Element) {
  if (el.closest(ignoredSelector)) return true
  if ((el.localName === 'math' || el.localName === 'mjx-container' || el.localName === 'svg') &&
      el.parentElement?.closest(inlineHostSelector)) return true
  return isHidden(el)
}

function contains(outer: DOMRect, inner: DOMRect, tol = 0) {
  return outer.left - tol <= inner.left && outer.top - tol <= inner.top &&
    outer.right + tol >= inner.right && outer.bottom + tol >= inner.bottom
}

function intersectionArea(a: DOMRect, b: DOMRect) {
  const w = Math.min(a.right, b.right) - Math.max(a.left, b.left)
  const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
  return w > 0 && h > 0 ? w * h : 0
}

function clamp01(v: number) {
  return Math.min(1, Math.max(0, v))
}

function clampedFraction(selection: DOMRect, bounds: DOMRect): RegionRect {
  if (bounds.width <= 0 || bounds.height <= 0) return { x: 0, y: 0, w: 1, h: 1 }
  const left = Math.max(bounds.left, Math.min(bounds.right, selection.left))
  const right = Math.max(bounds.left, Math.min(bounds.right, selection.right))
  const top = Math.max(bounds.top, Math.min(bounds.bottom, selection.top))
  const bottom = Math.max(bounds.top, Math.min(bounds.bottom, selection.bottom))
  let x = clamp01((left - bounds.left) / bounds.width)
  let y = clamp01((top - bounds.top) / bounds.height)
  let w = clamp01((right - left) / bounds.width)
  let h = clamp01((bottom - top) / bounds.height)
  if (w < 0.001) { w = Math.min(1, 0.001); x = Math.min(x, 1 - w) }
  if (h < 0.001) { h = Math.min(1, 0.001); y = Math.min(y, 1 - h) }
  return { x, y, w, h }
}

function domPath(root: HTMLElement, element: Element) {
  const path: number[] = []
  for (let child = element; child !== root && child.parentElement; child = child.parentElement) {
    path.unshift(Array.prototype.indexOf.call(child.parentElement.children, child))
  }
  return path
}

function elementLabel(element: Element) {
  const closestFigure = element.closest('figure')
  return (element instanceof HTMLImageElement && element.alt ||
    element.closest('table')?.caption?.textContent ||
    closestFigure?.querySelector('figcaption')?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200)
}

function locateByPathOrFingerprint(root: HTMLElement, path: number[], fp: string): Element | undefined {
  let element: Element | undefined = root
  for (const index of path) element = element?.children[index]
  if (element && fingerprint(element) === fp) return element
  // A figure or paragraph may have moved after an article edit. Restore it only on a unique match.
  const matches = Array.from(root.querySelectorAll(locateTargets)).filter(el => fingerprint(el) === fp)
  if (matches.length === 1) return matches[0]
  const visible = matches.filter(el => !isHidden(el))
  return visible.length === 1 ? visible[0] : undefined
}

export function captureHtmlRegion(root: HTMLElement, selection: DOMRect): { element: Element; region: HtmlRegion } {
  const selArea = selection.width * selection.height
  const rootBounds = root.getBoundingClientRect()
  if (selArea <= 0) {
    return {
      element: root,
      region: { path: [], fingerprint: fingerprint(root), label: '', ...clampedFraction(selection, rootBounds) }
    }
  }

  // 1. Visual elements (img, svg, canvas, video, table, pre): preserve exact fractional
  //    sub-regions because visual media scales proportionally across devices.
  const tol = Math.min(18, selection.width * 0.15, selection.height * 0.15)
  let visualEl: Element | undefined
  let visualRect: DOMRect | undefined
  for (const candidate of root.querySelectorAll(visualTargets)) {
    if (isIgnored(candidate)) continue
    const r = candidate.getBoundingClientRect()
    if (r.width < 4 || r.height < 4) continue
    const inter = intersectionArea(r, selection)
    if (inter / selArea >= 0.8 && contains(r, selection, tol)) {
      if (!visualEl || visualEl.contains(candidate) || r.width * r.height < visualRect!.width * visualRect!.height) {
        visualEl = candidate
        visualRect = r
      }
    }
  }
  if (visualEl && visualRect) {
    const coverEl = intersectionArea(visualRect, selection) / (visualRect.width * visualRect.height)
    const rect = coverEl >= 0.9 ? { x: 0, y: 0, w: 1, h: 1 } : clampedFraction(selection, visualRect)
    return {
      element: visualEl,
      region: { path: domPath(root, visualEl), fingerprint: fingerprint(visualEl), label: elementLabel(visualEl), ...rect }
    }
  }

  // 2. Single semantic block (paragraph, card div, callout, formula, figure, etc.):
  //    snap when the drag closely wraps a single block, even with loose outer padding.
  let best: { el: Element; r: DOMRect; iou: number; coverEl: number; coverSel: number } | undefined
  for (const candidate of root.querySelectorAll(locateTargets)) {
    if (candidate === root || isIgnored(candidate)) continue
    const r = candidate.getBoundingClientRect()
    if (r.width < 4 || r.height < 4) continue
    const elArea = r.width * r.height
    const inter = intersectionArea(r, selection)
    if (inter <= 0) continue
    const coverSel = inter / selArea
    const coverEl = inter / elArea
    const iou = inter / (selArea + elArea - inter)
    if (iou < 0.55 && !(coverEl >= 0.82 && coverSel >= 0.65)) continue
    const better = !best ||
      iou > best.iou + 0.02 ||
      (Math.abs(iou - best.iou) <= 0.02 && (best.el.contains(candidate) || elArea < best.r.width * best.r.height))
    if (better) best = { el: candidate, r, iou, coverEl, coverSel }
  }
  if (best) {
    const snapThreshold = best.el.localName === 'section' ? 0.92 : 0.82
    const rect = best.coverEl >= snapThreshold ? { x: 0, y: 0, w: 1, h: 1 } : clampedFraction(selection, best.r)
    return {
      element: best.el,
      region: { path: domPath(root, best.el), fingerprint: fingerprint(best.el), label: elementLabel(best.el), ...rect }
    }
  }

  // 3. Multi-block span: anchor the first and last intersected atomic blocks so
  //    the box dynamically recomputes their union across any viewport width or reflow.
  const marginY = Math.min(36, Math.max(16, selection.height * 0.15))
  const rawSpan: Array<{ el: Element; r: DOMRect; coverEl: number }> = []
  for (const candidate of root.querySelectorAll(atomicTargets)) {
    if (candidate === root || isIgnored(candidate)) continue
    const r = candidate.getBoundingClientRect()
    if (r.width < 4 || r.height < 4) continue
    const elArea = r.width * r.height
    if (elArea > selArea * 2.2) continue
    if (r.top < selection.top - marginY || r.bottom > selection.bottom + marginY) continue
    const inter = intersectionArea(r, selection)
    if (inter <= 0) continue
    const coverEl = inter / elArea
    if (coverEl >= 0.5) {
      rawSpan.push({ el: candidate, r, coverEl })
    }
  }
  const span = rawSpan.filter(item => !rawSpan.some(other => other !== item && item.el.contains(other.el)))
  if (span.length >= 2) {
    const startEl = span[0].el
    const endEl = span[span.length - 1].el
    return {
      element: startEl,
      region: {
        path: domPath(root, startEl),
        fingerprint: fingerprint(startEl),
        endPath: domPath(root, endEl),
        endFingerprint: fingerprint(endEl),
        label: elementLabel(startEl),
        x: 0, y: 0, w: 1, h: 1
      }
    }
  }
  if (span.length === 1) {
    const only = span[0]
    const rect = only.coverEl >= 0.82 ? { x: 0, y: 0, w: 1, h: 1 } : clampedFraction(selection, only.r)
    return {
      element: only.el,
      region: { path: domPath(root, only.el), fingerprint: fingerprint(only.el), label: elementLabel(only.el), ...rect }
    }
  }

  // 4. Fallback: smallest containing element in locateTargets (or root).
  let element: Element = root
  let bounds = rootBounds
  for (const candidate of root.querySelectorAll(locateTargets)) {
    if (isIgnored(candidate)) continue
    const rect = candidate.getBoundingClientRect()
    if (contains(rect, selection) && (element.contains(candidate) || rect.width * rect.height < bounds.width * bounds.height)) {
      element = candidate
      bounds = rect
    }
  }
  return {
    element,
    region: {
      path: domPath(root, element),
      fingerprint: fingerprint(element),
      label: elementLabel(element),
      ...clampedFraction(selection, bounds)
    }
  }
}

export function locateHtmlRegion(root: HTMLElement, region: HtmlRegion): Element | undefined {
  return locateByPathOrFingerprint(root, region.path, region.fingerprint)
}

export function locateHtmlRegionEnd(root: HTMLElement, region: HtmlRegion): Element | undefined {
  if (!region.endPath || !region.endFingerprint) return undefined
  return locateByPathOrFingerprint(root, region.endPath, region.endFingerprint)
}

export function regionBounds(region: RegionRect, bounds: DOMRect) {
  return new DOMRect(bounds.x + region.x * bounds.width, bounds.y + region.y * bounds.height,
    region.w * bounds.width, region.h * bounds.height)
}

function commonAncestor(a: Element, b: Element, root: HTMLElement): Element {
  let node: Element | null = a
  while (node && node !== root && !node.contains(b)) node = node.parentElement
  return node && root.contains(node) ? node : root
}

function clippedElementRect(el: Element, stopAt: Element): DOMRect | undefined {
  const r = el.getBoundingClientRect()
  if (r.width < 2 || r.height < 2) return undefined
  let { left, top, right, bottom } = r
  for (let parent = el.parentElement; parent && parent !== stopAt && stopAt.contains(parent); parent = parent.parentElement) {
    const style = getComputedStyle(parent)
    const viewport = parent.getBoundingClientRect()
    if (style.overflowX !== 'visible') {
      left = Math.max(left, viewport.left)
      right = Math.min(right, viewport.right)
    }
    if (style.overflowY !== 'visible') {
      top = Math.max(top, viewport.top)
      bottom = Math.min(bottom, viewport.bottom)
    }
  }
  return right > left && bottom > top ? new DOMRect(left, top, right - left, bottom - top) : undefined
}

function spanRect(startEl: Element, endEl: Element, root: HTMLElement): DOMRect {
  const ancestor = commonAncestor(startEl, endEl, root)
  const startRect = clippedElementRect(startEl, ancestor) ?? startEl.getBoundingClientRect()
  const endRect = clippedElementRect(endEl, ancestor) ?? endEl.getBoundingClientRect()
  let left = Math.min(startRect.left, endRect.left)
  let top = Math.min(startRect.top, endRect.top)
  let right = Math.max(startRect.right, endRect.right)
  let bottom = Math.max(startRect.bottom, endRect.bottom)

  if (startEl !== endEl && (startEl.compareDocumentPosition(endEl) & Node.DOCUMENT_POSITION_FOLLOWING)) {
    const walker = document.createTreeWalker(ancestor, NodeFilter.SHOW_ELEMENT)
    walker.currentNode = startEl
    let current = walker.nextNode() as Element | null
    while (current && current !== endEl) {
      if (!isIgnored(current) && !current.contains(endEl) && !startEl.contains(current)) {
        const r = clippedElementRect(current, ancestor)
        if (r && getComputedStyle(current).position !== 'fixed') {
          left = Math.min(left, r.left)
          top = Math.min(top, r.top)
          right = Math.max(right, r.right)
          bottom = Math.max(bottom, r.bottom)
        }
        // Skip descendants of an already-unioned node.
        let next = walker.nextSibling() as Element | null
        while (!next) {
          const parent = walker.parentNode()
          if (!parent || parent === ancestor) break
          next = walker.nextSibling() as Element | null
        }
        current = next
        continue
      }
      current = walker.nextNode() as Element | null
    }
  }
  return new DOMRect(left, top, Math.max(0, right - left), Math.max(0, bottom - top))
}

export function visibleRegionBounds(el: Element, region: HtmlRegion, root: HTMLElement) {
  if (isHidden(el)) return undefined
  const endEl = locateHtmlRegionEnd(root, region)
  if (endEl && isHidden(endEl)) return undefined
  const box = endEl
    ? spanRect(el, endEl, root)
    : regionBounds(region, el.getBoundingClientRect())
  let { left, top, right, bottom } = box
  const clipStart = endEl ? commonAncestor(el, endEl, root) : el
  for (let parent = clipStart.parentElement; parent && root.contains(parent); parent = parent.parentElement) {
    const style = getComputedStyle(parent)
    const viewport = parent.getBoundingClientRect()
    if (style.overflowX !== 'visible') {
      left = Math.max(left, viewport.left)
      right = Math.min(right, viewport.right)
    }
    if (style.overflowY !== 'visible') {
      top = Math.max(top, viewport.top)
      bottom = Math.min(bottom, viewport.bottom)
    }
  }
  if (right > left && bottom > top) return new DOMRect(left, top, right - left, bottom - top)
}

export function revealHtmlRegion(el: Element, region: HtmlRegion, root: HTMLElement) {
  const endEl = locateHtmlRegionEnd(root, region)
  const startNode = endEl ? commonAncestor(el, endEl, root) : el
  for (let parent = startNode.parentElement; parent && root.contains(parent); parent = parent.parentElement) {
    if (parent instanceof HTMLDetailsElement) parent.open = true
  }
  for (let parent = startNode.parentElement; parent && root.contains(parent); parent = parent.parentElement) {
    if (parent.scrollWidth <= parent.clientWidth || !['auto', 'scroll'].includes(getComputedStyle(parent).overflowX)) continue
    const box = endEl ? spanRect(el, endEl, root) : regionBounds(region, el.getBoundingClientRect())
    const viewport = parent.getBoundingClientRect()
    if (box.left < viewport.left || box.right > viewport.right) {
      parent.scrollBy({ left: box.x - viewport.x - (parent.clientWidth - box.width) / 2, behavior: 'instant' })
    }
  }
}

export function cropHtmlRegion(image: HTMLImageElement, region: HtmlRegion, maxWidth: number, maxHeight: number) {
  if (!image.complete || !image.naturalWidth) return
  const width = image.naturalWidth * region.w, height = image.naturalHeight * region.h
  const scale = Math.min(1, maxWidth / width, maxHeight / height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  canvas.getContext('2d')?.drawImage(image, image.naturalWidth * region.x, image.naturalHeight * region.y,
    width, height, 0, 0, canvas.width, canvas.height)
  return canvas
}
