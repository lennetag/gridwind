import { canMoveTo, key, neighbors } from '../core/grid'
import type { GridPoint, TileData } from '../core/types'

export function findPath(start: GridPoint, target: GridPoint, tileMap: TileData[][]) {
  if (start.x === target.x && start.y === target.y) {
    return [start]
  }

  const frontier: GridPoint[] = [start]
  const cameFrom = new Map<string, string | null>()
  cameFrom.set(key(start.x, start.y), null)

  while (frontier.length > 0) {
    const current = frontier.shift()
    if (!current) {
      break
    }

    if (current.x === target.x && current.y === target.y) {
      break
    }

    for (const next of neighbors(current.x, current.y)) {
      if (!canMoveTo(next.x, next.y, tileMap)) {
        continue
      }

      const nextKey = key(next.x, next.y)
      if (cameFrom.has(nextKey)) {
        continue
      }

      cameFrom.set(nextKey, key(current.x, current.y))
      frontier.push(next)
    }
  }

  const targetKey = key(target.x, target.y)
  if (!cameFrom.has(targetKey)) {
    return []
  }

  const path: GridPoint[] = []
  let cursor: string | null = targetKey

  while (cursor) {
    const [x, y] = cursor.split(',').map(Number)
    path.push({ x, y })
    cursor = cameFrom.get(cursor) ?? null
  }

  return path.reverse()
}
