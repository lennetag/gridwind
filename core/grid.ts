import * as THREE from 'three'
import { WORLD_CONFIG } from '../config/gameConfig'
import type { GridPoint, TileData } from './types'

export function inBounds(x: number, y: number) {
  return x >= 0 && y >= 0 && x < WORLD_CONFIG.mapSize && y < WORLD_CONFIG.mapSize
}

export function neighbors(x: number, y: number) {
  return [
    { x: x + 1, y },
    { x: x - 1, y },
    { x, y: y + 1 },
    { x, y: y - 1 },
  ].filter((point) => inBounds(point.x, point.y))
}

export function key(x: number, y: number) {
  return `${x},${y}`
}

export function tileToWorld(x: number, y: number) {
  return new THREE.Vector3(
    (x - WORLD_CONFIG.mapSize / 2) * WORLD_CONFIG.tileSpacing,
    0,
    (y - WORLD_CONFIG.mapSize / 2) * WORLD_CONFIG.tileSpacing,
  )
}

export function directionToRotation(dx: number, dy: number) {
  if (dx === 1) {
    return -Math.PI / 2
  }
  if (dx === -1) {
    return Math.PI / 2
  }
  if (dy === 1) {
    return Math.PI
  }
  return 0
}

export function isLandLike(tile: TileData) {
  return tile.type === 'land' || tile.type === 'port'
}

export function canMoveTo(x: number, y: number, tileMap: TileData[][]) {
  return inBounds(x, y) && tileMap[y][x].type === 'water'
}

export function isPortTradeAdjacent(a: GridPoint, b: GridPoint) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) === 1
}

export function manhattanDistance(a: GridPoint, b: GridPoint) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
}
