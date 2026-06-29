import type * as THREE from 'three'
import type { CARGO_RESOURCES } from '../data/resources'

export type CargoResource = (typeof CARGO_RESOURCES)[number]
export type CargoResourceId = CargoResource['id']
export type TileType = 'water' | 'land' | 'port'

export interface TileData {
  type: TileType
  height: number
  variant: number
  islandId: number | null
  portId: number | null
}

export interface GridPoint {
  x: number
  y: number
}

export interface WaterTile {
  mesh: THREE.Mesh
  baseY: number
  phase: number
}

export interface WakeParticle {
  mesh: THREE.Mesh
  life: number
  maxLife: number
  velocity: THREE.Vector3
}

export interface ShipModel {
  group: THREE.Group
  hull: THREE.Group
}

export interface ShipStats {
  cannonPower: number
  boardingPower: number
  hullStrength: number
  maxHullStrength: number
  courage: number
  fireAccuracy: number
}

export interface PirateOverlay {
  group: THREE.Group
  fill: THREE.InstancedMesh
  borderSegments: THREE.InstancedMesh
  routeSegments: THREE.InstancedMesh
}

export interface PortData {
  id: number
  islandId: number
  name: string
  tile: GridPoint
  isActive: boolean
  movementSpentSinceTrade: number
  hasClearedNearbyShips: boolean
  offer: {
    resourceId: CargoResourceId
    quantity: number
  }
  bubbleSprite: THREE.Sprite
}

export interface DraftCargoEntry {
  resourceId: CargoResourceId
  origin: 'ship' | 'port'
}

export interface PortMarketDraft {
  offer: CargoResourceId[]
  vessel: DraftCargoEntry[]
  sellback: DraftCargoEntry[]
}

export interface BattleState {
  playerShipId: number
  pirateShipId: number
}

export interface ShipwreckData {
  sprite: THREE.Sprite
  tile: GridPoint
}
