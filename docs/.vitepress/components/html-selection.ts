import type { HtmlRegion, RegionRect } from './annotations'

const visualTargets = 'img,svg,canvas,video,table,pre'
const atomicUnitSelector = 'p,li,blockquote,h1,h2,h3,h4,h5,h6,dt,dd,figcaption,summary,mjx-container,.katex-display,pre'
const atomicTargets = 'img,svg,canvas,video,table,pre,figure,p,li,blockquote,h1,h2,h3,h4,h5,h6,dt,dd,figcaption,summary,.math-block,.katex-display,mjx-container[display="true"],article,aside,details,div'
const locateTargets = atomicTargets + ',mjx-container,math,section,[id]'
const ignoredSelector = 'button,.notebook-marks,.annotation-mark,.annotation-drag,.math-copy-btn,.katex-mathml,.math-inline,mjx-assistive-mml,sup,sub'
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

function isInsideAtomicUnit(el: Element) {
  return !!el.parentElement?.closest(atomicUnitSelector)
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

function boxFraction(selection: DOMRect, bounds: DOMRect, standardizeX: boolean): RegionRect {
  const f = clampedFraction(selection, bounds)
  if (standardizeX && bounds.width > 0 && (selection.right - selection.left >= bounds.width * 0.78 || f.w >= 0.78)) {
    f.x = 0
    f.w = 1
  }
  return f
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

  // 1. Visual media (img, svg, canvas, video, table, pre): preserve exact fractional
  //    sub-regions because visual media scales proportionally across devices.
  const tol = Math.min(12, selection.width * 0.1, selection.height * 0.1)
  let visualEl: Element | undefined
  let visualRect: DOMRect | undefined
  for (const candidate of root.querySelectorAll(visualTargets)) {
    if (isIgnored(candidate)) continue
    const r = candidate.getBoundingClientRect()
    if (r.width < 4 || r.height < 4) continue
    const inter = intersectionArea(r, selection)
    if (inter / selArea >= 0.85 && contains(r, selection, tol)) {
      if (!visualEl || visualEl.contains(candidate) || r.width * r.height < visualRect!.width * visualRect!.height) {
        visualEl = candidate
        visualRect = r
      }
    }
  }
  if (visualEl && visualRect) {
    return {
      element: visualEl,
      region: {
        path: domPath(root, visualEl),
        fingerprint: fingerprint(visualEl),
        label: elementLabel(visualEl),
        ...clampedFraction(selection, visualRect)
      }
    }
  }

  // 2. Collect intersected leaf atomic blocks in DOM order without outward vertical snapping.
  const minW = Math.min(8, selection.width * 0.15)
  const minH = Math.min(4, selection.height * 0.08)
  const raw: Array<{ el: Element; r: DOMRect }> = []
  for (const candidate of root.querySelectorAll(atomicTargets)) {
    if (candidate === root || isIgnored(candidate) || isInsideAtomicUnit(candidate)) continue
    const r = candidate.getBoundingClientRect()
    if (r.width < 4 || r.height < 4) continue
    const interW = Math.min(r.right, selection.right) - Math.max(r.left, selection.left)
    const interH = Math.min(r.bottom, selection.bottom) - Math.max(r.top, selection.top)
    if (interW < Math.min(minW, r.width * 0.15) || interH < Math.min(minH, r.height * 0.15)) continue
    raw.push({ el: candidate, r })
  }
  const leaves = raw.filter(item => !raw.some(other => other !== item && item.el.contains(other.el)))

  // 3. Single block: keep exact vertical range, optionally standardizing horizontal width.
  if (leaves.length === 1) {
    const only = leaves[0]
    if (contains(only.r, selection, 14)) {
      return {
        element: only.el,
        region: {
          path: domPath(root, only.el),
          fingerprint: fingerprint(only.el),
          label: elementLabel(only.el),
          ...boxFraction(selection, only.r, true)
        }
      }
    }
  }

  // 4. Multi-block span: anchor startEl and endEl with exact vertical endpoints (y on startEl, endY on endEl).
  if (leaves.length >= 2) {
    const startItem = leaves[0]
    const endItem = leaves[leaves.length - 1]
    if (startItem.el !== endItem.el &&
        (startItem.el.compareDocumentPosition(endItem.el) & Node.DOCUMENT_POSITION_FOLLOWING) &&
        endItem.r.top >= startItem.r.top - 4) {
      const y = Math.min(0.999, clamp01((selection.top - startItem.r.top) / startItem.r.height))
      const h = Math.max(0.001, 1 - y)
      const endY = Math.max(0.001, clamp01((selection.bottom - endItem.r.top) / endItem.r.height))
      const uBox = spanUnionBounds(startItem.el, endItem.el, root)
      const { x, w } = boxFraction(selection, uBox, true)
      return {
        element: startItem.el,
        region: {
          path: domPath(root, startItem.el),
          fingerprint: fingerprint(startItem.el),
          endPath: domPath(root, endItem.el),
          endFingerprint: fingerprint(endItem.el),
          endY,
          label: elementLabel(startItem.el),
          x, y, w, h
        }
      }
    }
  }

  // 5. Fallback: smallest visible containing element in locateTargets (or root).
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
      ...boxFraction(selection, bounds, false)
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
    const style = typeof getComputedStyle === 'function' ? getComputedStyle(parent) : undefined
    const viewport = parent.getBoundingClientRect()
    if (style && style.overflowX !== 'visible') {
      left = Math.max(left, viewport.left)
      right = Math.min(right, viewport.right)
    }
    if (style && style.overflowY !== 'visible') {
      top = Math.max(top, viewport.top)
      bottom = Math.min(bottom, viewport.bottom)
    }
  }
  return right > left && bottom > top ? new DOMRect(left, top, right - left, bottom - top) : undefined
}

function spanUnionBounds(startEl: Element, endEl: Element, root: HTMLElement): DOMRect {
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
        const pos = typeof getComputedStyle === 'function' ? getComputedStyle(current).position : 'static'
        if (r && pos !== 'fixed') {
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

function spanRect(startEl: Element, endEl: Element, region: HtmlRegion, root: HTMLElement): DOMRect {
  const union = spanUnionBounds(startEl, endEl, root)
  if (region.endY === undefined) return regionBounds(region, union)
  const startRect = clippedElementRect(startEl, root) ?? startEl.getBoundingClientRect()
  const endRect = clippedElementRect(endEl, root) ?? endEl.getBoundingClientRect()
  const top = startRect.top + region.y * startRect.height
  const rawBottom = endRect.top + region.endY * endRect.height
  const bottom = Math.max(top + 2, rawBottom)
  const left = union.left + region.x * union.width
  const width = Math.max(2, region.w * union.width)
  return new DOMRect(left, top, width, bottom - top)
}

export function visibleRegionBounds(el: Element, region: HtmlRegion, root: HTMLElement) {
  if (isHidden(el)) return undefined
  const endEl = locateHtmlRegionEnd(root, region)
  if (endEl && isHidden(endEl)) return undefined
  const box = endEl
    ? spanRect(el, endEl, region, root)
    : regionBounds(region, el.getBoundingClientRect())
  let { left, top, right, bottom } = box
  const clipStart = endEl ? commonAncestor(el, endEl, root) : el
  for (let parent = clipStart.parentElement; parent && root.contains(parent); parent = parent.parentElement) {
    const style = typeof getComputedStyle === 'function' ? getComputedStyle(parent) : undefined
    const viewport = parent.getBoundingClientRect()
    if (style && style.overflowX !== 'visible') {
      left = Math.max(left, viewport.left)
      right = Math.min(right, viewport.right)
    }
    if (style && style.overflowY !== 'visible') {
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
    const box = endEl ? spanRect(el, endEl, region, root) : regionBounds(region, el.getBoundingClientRect())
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
