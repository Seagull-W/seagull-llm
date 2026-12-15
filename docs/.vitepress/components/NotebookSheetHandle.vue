<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'

const expanded = defineModel<boolean>('expanded', { required:true })
const emit = defineEmits<{ close:[] }>()
const handle = ref<HTMLButtonElement>()
// The sheet is pinned at its tallest snap for the whole drag and moved with a
// transform. Changing its height on every pointer move relaid out the list,
// the editor and the container queries each frame, which made dragging judder.
const ceiling = .94
let drag: {
  host:HTMLElement; id:number; y:number; lastY:number; lastTime:number; velocityY:number; fraction:number; snapHeight:number
  base?:number
} | undefined
let moved = false

function start(event:PointerEvent) {
  if (event.button !== 0 || !event.isPrimary) return
  const host = handle.value?.closest<HTMLElement>('.annotation-notebook')
  if (!host) return
  moved = false
  const style = getComputedStyle(host)
  const basis = style.getPropertyValue('--notebook-snap-height').trim()
  // Registered CSS lengths resolve to px. Older engines use the layout viewport.
  const snapHeight = basis.endsWith('px') ? parseFloat(basis) : document.documentElement.clientHeight
  if (snapHeight <= 0) return
  drag = {
    host, id:event.pointerId, y:event.clientY, lastY:event.clientY, lastTime:event.timeStamp,
    velocityY:0, fraction:Number(style.getPropertyValue('--notebook-sheet-fraction')), snapHeight
  }
  handle.value!.setPointerCapture(event.pointerId)
}
function pin(d:NonNullable<typeof drag>) {
  const before = d.host.getBoundingClientRect().top
  d.host.classList.add('sheet-dragging')
  d.host.style.setProperty('--notebook-sheet-fraction', String(ceiling))
  d.base = before - d.host.getBoundingClientRect().top
}
function move(event:PointerEvent) {
  if (!drag || drag.id !== event.pointerId) return
  const distance = drag.y - event.clientY
  if (!moved && Math.abs(distance) < 5) return
  if (!moved) pin(drag)
  moved = true
  const dt = event.timeStamp - drag.lastTime
  if (dt > 0) {
    const instant = (event.clientY - drag.lastY) / dt
    drag.velocityY = drag.velocityY * .45 + instant * .55
  }
  drag.lastY = event.clientY
  drag.lastTime = event.timeStamp
  const raw = drag.fraction + distance / drag.snapHeight
  // Rubber-band resistance when pulling past the expanded ceiling.
  const fraction = raw > .88 ? Math.min(ceiling, .88 + (raw - .88) * .22) : Math.max(0, raw)
  const offset = Math.max(0, drag.base! - (fraction - drag.fraction) * drag.snapHeight)
  drag.host.style.transform = `translate3d(0,${offset}px,0)`
}
function reset() {
  if (!drag) return
  drag.host.classList.remove('sheet-dragging')
  drag.host.style.removeProperty('--notebook-sheet-fraction')
  drag.host.style.removeProperty('transform')
  drag = undefined
}
function end(event:PointerEvent) {
  if (!drag || drag.id !== event.pointerId) return
  const released = drag.fraction + (drag.y - event.clientY) / drag.snapHeight
  const flick = drag.velocityY
  if (moved) {
    if (flick < -.45) expanded.value = true
    else if (flick > .45) {
      if (drag.fraction > .62) expanded.value = false
      else emit('close')
    } else if (released < .20) emit('close')
    else expanded.value = released > .58
  }
  reset()
}
function toggle(event:MouseEvent) {
  // Pointer capture also produces a click after a completed drag.
  if (event.detail === 0 || !moved) expanded.value = !expanded.value
}
onBeforeUnmount(reset)
</script>
<template>
  <button ref="handle" type="button" class="notebook-sheet-handle"
    :aria-label="expanded ? '将笔记缩至半屏' : '展开笔记至全屏'" :aria-expanded="expanded"
    @pointerdown="start" @pointermove="move" @pointerup="end" @pointercancel="reset" @lostpointercapture="reset"
    @keydown.up.prevent="expanded=true" @keydown.down.prevent="expanded ? expanded=false : emit('close')" @click="toggle">
    <span aria-hidden="true"></span>
  </button>
</template>
