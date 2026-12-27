export function mapVideoPointToStage(point, videoSize, stageSize) {
  if (!point || !videoSize?.width || !videoSize?.height || !stageSize?.width || !stageSize?.height) {
    return point
  }

  const scale = Math.max(stageSize.width / videoSize.width, stageSize.height / videoSize.height)
  const displayedWidth = videoSize.width * scale
  const displayedHeight = videoSize.height * scale
  const offsetX = (stageSize.width - displayedWidth) / 2
  const offsetY = (stageSize.height - displayedHeight) / 2

  return {
    x: point.x * scale + offsetX,
    y: point.y * scale + offsetY
  }
}

export function prefersReducedMotion() {
  return typeof window !== 'undefined'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
