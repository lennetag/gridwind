import * as THREE from 'three'
import { PLAYER_CONFIG } from '../config/gameConfig'
import type { CargoResourceId, GridPoint, ShipModel, ShipStats } from '../core/types'
import { Ship } from './Ship'

interface PlayerShipOptions {
  id: number
  name: string
  tile: GridPoint
  cargo: CargoResourceId[]
  gold: number
  stats: ShipStats
  model: ShipModel
  selectionIndicator: THREE.Group
}

export class PlayerShip extends Ship {
  readonly selectionIndicator: THREE.Group
  moving = false
  readonly from = new THREE.Vector3()
  readonly to = new THREE.Vector3()
  progress = 0
  movementPoints = PLAYER_CONFIG.startingMovementPoints
  movementPath: GridPoint[] = []
  wakeTimer = 0
  readonly engagedPirateIdsThisOrder = new Set<number>()

  constructor(options: PlayerShipOptions) {
    super({
      id: options.id,
      name: options.name,
      group: options.model.group,
      hull: options.model.hull,
      tile: options.tile,
      cargoCapacity: PLAYER_CONFIG.startingCargoCapacity,
      cargo: options.cargo,
      gold: options.gold,
      stats: options.stats,
    })
    this.selectionIndicator = options.selectionIndicator
  }
}
