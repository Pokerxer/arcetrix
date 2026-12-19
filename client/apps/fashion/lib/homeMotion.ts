export function motionProgress(distance: number, length: number) {
  return length > 0 ? Math.max(0, Math.min(1, distance / length)) : 0
}

export function swipeStep(dx: number, dy: number) {
  if (Math.abs(dx) < 52 || Math.abs(dx) < Math.abs(dy) * 1.6) return 0
  return dx < 0 ? 1 : -1
}

export function moveIndex(current: number, step: number, count: number) {
  return count > 1 ? (current + step + count) % count : 0
}
