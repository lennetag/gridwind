import * as THREE from 'three'
import { PORT_CONFIG, WORLD_CONFIG } from '../config/gameConfig'
import { inBounds, isLandLike, key, manhattanDistance, neighbors } from '../core/grid'
import { noise, shuffle } from '../core/random'
import type { CargoResourceId, GridPoint, PortData, TileData } from '../core/types'
import { CARGO_RESOURCES, PIRATE_ONLY_RESOURCE_IDS, PORT_RESOURCE_IDS } from '../data/resources'
import { ROUTE_PORT_NAMES } from '../data/routePorts'

const PORT_RESOURCE_ID_SET = new Set<CargoResourceId>(PORT_RESOURCE_IDS)
const PIRATE_RESOURCE_ID_SET = new Set<CargoResourceId>([...PORT_RESOURCE_IDS, ...PIRATE_ONLY_RESOURCE_IDS])

export function getResource(resourceId: CargoResourceId) {
  const resource = CARGO_RESOURCES.find((entry) => entry.id === resourceId)
  if (!resource) {
    throw new Error(`Unknown resource: ${resourceId}`)
  }
  return resource
}

export function getPortResourcePool() {
  return CARGO_RESOURCES.filter((resource) => PORT_RESOURCE_ID_SET.has(resource.id))
}

export function getPirateResourcePool() {
  return CARGO_RESOURCES.filter((resource) => PIRATE_RESOURCE_ID_SET.has(resource.id))
}

export function generateMap(size: number) {
  const tileMap: TileData[][] = Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => ({
      type: 'water',
      height: 0,
      variant: noise(x * 0.32, y * 0.32),
      islandId: null,
      portId: null,
    })),
  )

  let placed = 0
  let safety = 0
  while (placed < WORLD_CONFIG.islandCount && safety < 1200) {
    safety += 1
    const islandSize = weightedIslandSize()
    if (placeIsland(tileMap, islandSize, placed)) {
      placed += 1
    }
  }

  return tileMap
}

export function createPorts(tileMap: TileData[][]) {
  const portList: PortData[] = []
  const islandIds = new Set<number>()

  for (const row of tileMap) {
    for (const tile of row) {
      if (tile.islandId !== null) {
        islandIds.add(tile.islandId)
      }
    }
  }

  for (const islandId of islandIds) {
    const shorelineTiles: GridPoint[] = []

    for (let y = 0; y < WORLD_CONFIG.mapSize; y += 1) {
      for (let x = 0; x < WORLD_CONFIG.mapSize; x += 1) {
        const tile = tileMap[y][x]
        if (tile.islandId === islandId && tile.type === 'land' && isCoast(tileMap, x, y)) {
          shorelineTiles.push({ x, y })
        }
      }
    }

    const chosen = shorelineTiles[Math.floor(Math.random() * shorelineTiles.length)]
    if (!chosen) {
      continue
    }

    const portResourcePool = getPortResourcePool()
    const resource = portResourcePool[Math.floor(Math.random() * portResourcePool.length)]
    const tile = tileMap[chosen.y][chosen.x]
    tile.type = 'port'

    const port: PortData = {
      id: portList.length,
      islandId,
      name: ROUTE_PORT_NAMES[portList.length % ROUTE_PORT_NAMES.length],
      tile: chosen,
      isActive: true,
      movementSpentSinceTrade: 0,
      hasClearedNearbyShips: false,
      offer: {
        resourceId: resource.id,
        quantity: PORT_CONFIG.offerQuantityMin + Math.floor(Math.random() * PORT_CONFIG.offerQuantityMax),
      },
      bubbleSprite: new THREE.Sprite(),
    }

    tile.portId = port.id
    portList.push(port)
  }

  return portList
}

export function isCoast(tileMap: TileData[][], x: number, y: number) {
  return neighbors(x, y).some((point) => tileMap[point.y][point.x].type === 'water')
}

export function isCoastalWater(tileMap: TileData[][], x: number, y: number) {
  return neighbors(x, y).some((point) => isLandLike(tileMap[point.y][point.x]))
}

export function findOpenWaterTile(tileMap: TileData[][]) {
  const center = Math.floor(WORLD_CONFIG.mapSize / 2)

  for (let radius = 0; radius < WORLD_CONFIG.mapSize; radius += 1) {
    for (let y = center - radius; y <= center + radius; y += 1) {
      for (let x = center - radius; x <= center + radius; x += 1) {
        if (inBounds(x, y) && tileMap[y][x].type === 'water' && !isCoastalWater(tileMap, x, y)) {
          return { x, y }
        }
      }
    }
  }

  return { x: 0, y: 0 }
}

export function findPirateSpawnTile(tileMap: TileData[][], portList: PortData[], usedTiles: Set<string>, influenceRadius: number) {
  const candidates: GridPoint[] = []

  for (let y = 0; y < WORLD_CONFIG.mapSize; y += 1) {
    for (let x = 0; x < WORLD_CONFIG.mapSize; x += 1) {
      if (tileMap[y][x].type !== 'water' || usedTiles.has(key(x, y))) {
        continue
      }

      const tooCloseToPort = portList.some((port) => manhattanDistance({ x, y }, port.tile) <= influenceRadius)
      if (!tooCloseToPort) {
        candidates.push({ x, y })
      }
    }
  }

  return candidates[Math.floor(Math.random() * candidates.length)] ?? findOpenWaterTile(tileMap)
}

function weightedIslandSize() {
  const roll = Math.random()
  if (roll < 0.08) {
    return WORLD_CONFIG.islandSizes[0]
  }
  if (roll < 0.38) {
    return WORLD_CONFIG.islandSizes[1]
  }
  return WORLD_CONFIG.islandSizes[2]
}

function placeIsland(tileMap: TileData[][], islandSize: number, islandId: number) {
  const origin = {
    x: 4 + Math.floor(Math.random() * (WORLD_CONFIG.mapSize - 8)),
    y: 4 + Math.floor(Math.random() * (WORLD_CONFIG.mapSize - 8)),
  }

  if (!canStartIsland(origin.x, origin.y, tileMap)) {
    return false
  }

  const island = createIslandSeed(origin, islandSize)
  if (island.some((point) => !canSeedTile(point.x, point.y, tileMap))) {
    return false
  }

  const frontier: GridPoint[] = [...island]
  const visited = new Set(island.map((point) => key(point.x, point.y)))
  const targetBroadTiles = islandSize >= 12 ? 6 : islandSize >= 8 ? 3 : 1
  let broadenedTiles = 0

  while (island.length < islandSize && frontier.length > 0) {
    const current = frontier[Math.floor(Math.random() * frontier.length)]
    const options = shuffle(neighbors(current.x, current.y)).filter((point) => {
      if (visited.has(key(point.x, point.y))) {
        return false
      }
      visited.add(key(point.x, point.y))
      return canPaintLand(point.x, point.y, tileMap, island, islandSize, broadenedTiles, targetBroadTiles)
    })

    if (options.length === 0) {
      frontier.splice(frontier.indexOf(current), 1)
      continue
    }

    options.sort((a, b) => scoreIslandCandidate(b, island, islandSize, broadenedTiles, targetBroadTiles) - scoreIslandCandidate(a, island, islandSize, broadenedTiles, targetBroadTiles))
    const next = options[0]
    if (adjacentIslandCount(next.x, next.y, island) >= 2) {
      broadenedTiles += 1
    }
    island.push(next)
    frontier.push(next)
  }

  if (island.length !== islandSize) {
    return false
  }

  const centerX = island.reduce((sum, point) => sum + point.x, 0) / island.length
  const centerY = island.reduce((sum, point) => sum + point.y, 0) / island.length

  for (const point of island) {
    const distance = Math.abs(point.x - centerX) + Math.abs(point.y - centerY)
    const tile = tileMap[point.y][point.x]
    tile.type = 'land'
    tile.height = 0.75 + Math.max(0, 0.45 - distance * 0.08) + noise(point.x * 1.8, point.y * 1.6) * 0.18
    tile.variant = noise(point.x * 2.3, point.y * 2.1)
    tile.islandId = islandId
  }

  return true
}

function canStartIsland(x: number, y: number, tileMap: TileData[][]) {
  for (let yy = y - 3; yy <= y + 3; yy += 1) {
    for (let xx = x - 3; xx <= x + 3; xx += 1) {
      if (!inBounds(xx, yy) || isLandLike(tileMap[yy][xx])) {
        return false
      }
    }
  }
  return true
}

function canSeedTile(x: number, y: number, tileMap: TileData[][]) {
  return inBounds(x, y) && !isLandLike(tileMap[y][x])
}

function canPaintLand(
  x: number,
  y: number,
  tileMap: TileData[][],
  island: GridPoint[],
  islandSize: number,
  broadenedTiles: number,
  targetBroadTiles: number,
) {
  if (!inBounds(x, y) || isLandLike(tileMap[y][x])) {
    return false
  }

  const adjacentLand = adjacentIslandCount(x, y, island)
  if (adjacentLand === 0) {
    return false
  }

  if (adjacentLand >= 2) {
    return islandSize >= 8 && broadenedTiles < targetBroadTiles + 2
  }

  if (islandSize <= 4) {
    return true
  }

  const phase = island.length / islandSize
  if (phase < 0.35) {
    return true
  }

  const sameRow = island.some((point) => point.y === y)
  const sameColumn = island.some((point) => point.x === x)

  if (broadenedTiles < targetBroadTiles) {
    return !sameRow || !sameColumn
  }

  return !(sameRow && sameColumn && Math.random() < 0.65)
}

function scoreIslandCandidate(
  point: GridPoint,
  island: GridPoint[],
  islandSize: number,
  broadenedTiles: number,
  targetBroadTiles: number,
) {
  const adjacent = adjacentIslandCount(point.x, point.y, island)
  const sameRow = island.some((tile) => tile.y === point.y)
  const sameColumn = island.some((tile) => tile.x === point.x)
  const centerX = island.reduce((sum, tile) => sum + tile.x, 0) / island.length
  const centerY = island.reduce((sum, tile) => sum + tile.y, 0) / island.length
  const distanceFromCenter = Math.abs(point.x - centerX) + Math.abs(point.y - centerY)
  const occupiedNeighbors = neighbors(point.x, point.y).filter((neighbor) =>
    island.some((tile) => tile.x === neighbor.x && tile.y === neighbor.y),
  ).length

  let score = 0

  if (adjacent >= 2) {
    score += broadenedTiles < targetBroadTiles ? 6 : 2
  } else {
    score += islandSize <= 4 ? 3 : 1
  }

  if (sameRow) {
    score += 1.5
  }

  if (sameColumn) {
    score += 1.5
  }

  if (islandSize >= 12) {
    score += occupiedNeighbors * 2.4
    score -= distanceFromCenter * 0.15
  } else if (islandSize >= 8) {
    score += occupiedNeighbors * 1.8
    score -= distanceFromCenter * 0.22
  } else {
    score += occupiedNeighbors * 0.8
    score -= distanceFromCenter * 0.35
  }

  score += noise(point.x * 4.7, point.y * 3.9)

  return score
}

function createIslandSeed(origin: GridPoint, islandSize: number) {
  if (islandSize >= 12) {
    return [
      origin,
      { x: origin.x + 1, y: origin.y },
      { x: origin.x, y: origin.y + 1 },
      { x: origin.x + 1, y: origin.y + 1 },
    ]
  }

  if (islandSize >= 8) {
    return [
      origin,
      { x: origin.x + 1, y: origin.y },
      { x: origin.x, y: origin.y + 1 },
    ]
  }

  return [origin]
}

function adjacentIslandCount(x: number, y: number, island: GridPoint[]) {
  let adjacentLand = 0
  for (const point of neighbors(x, y)) {
    if (island.some((entry) => entry.x === point.x && entry.y === point.y)) {
      adjacentLand += 1
    }
  }
  return adjacentLand
}
