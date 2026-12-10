function hash(id: string) {
  let value = 2166136261
  for (const character of id) {
    value = Math.imul(value ^ character.charCodeAt(0), 16777619)
  }
  return value >>> 0
}

export function projectColor(id: string) {
  return `hsl(${hash(id) % 360} 58% 65%)`
}

export function subProjectColor(projectId: string, childId: string | null) {
  const projectHue = hash(projectId) % 360
  if (!childId) return `hsl(${projectHue} 28% 64%)`

  const value = hash(childId)
  const hue = (projectHue + (value % 21) - 10 + 360) % 360
  const saturation = 50 + ((value >>> 8) % 3) * 10
  const lightness = 44 + ((value >>> 16) % 5) * 8

  return `hsl(${hue} ${saturation}% ${lightness}%)`
}
