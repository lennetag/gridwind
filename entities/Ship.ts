import type * as THREE from 'three'
import type { CargoResourceId, GridPoint, ShipStats } from '../core/types'
import { CargoHold } from './CargoHold'

interface ShipOptions {
  id: number
  name: string
  group: THREE.Group
  hull: THREE.Group
  tile: GridPoint
  cargoCapacity: number
  cargo: CargoResourceId[]
  gold: number
  stats: ShipStats
}

export abstract class Ship {
  readonly id: number
  name: string
  readonly group: THREE.Group
  readonly hull: THREE.Group
  readonly cargoHold: CargoHold
  tile: GridPoint
  heading: number
  bob: number
  gold: number
  stats: ShipStats
  isSunk = false
  isSinking = false
  sinkingProgress = 0

  protected constructor(options: ShipOptions) {
    this.id = options.id
    this.name = options.name
    this.group = options.group
    this.hull = options.hull
    this.tile = options.tile
    this.cargoHold = new CargoHold(options.cargoCapacity, options.cargo)
    this.gold = options.gold
    this.stats = options.stats
    this.heading = Math.PI / 4
    this.bob = Math.random() * Math.PI * 2
  }

  get cargo() {
    return this.cargoHold.getAll()
  }

  set cargo(items: CargoResourceId[]) {
    this.cargoHold.setAll(items)
  }

  get cargoCapacity() {
    return this.cargoHold.capacity
  }

  markSinking() {
    this.stats.hullStrength = 0
    this.isSinking = true
  }
}
