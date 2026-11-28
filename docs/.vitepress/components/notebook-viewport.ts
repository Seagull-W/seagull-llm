// Safari reports offsets beyond the layout viewport during elastic scrolling.
// Keep valid keyboard panning and clip embedded readers at their own bottom.
export function notebookViewport(layoutHeight: number, visual: Pick<VisualViewport, 'height' | 'offsetTop'>, ownerBottom = layoutHeight) {
  const height = Math.min(layoutHeight, visual.height)
  const top = Math.max(0, Math.min(visual.offsetTop, layoutHeight - height))
  const bottom = Math.min(ownerBottom, top + height)
  return { top, height: Math.max(0, bottom - top), inset: ownerBottom - bottom }
}
