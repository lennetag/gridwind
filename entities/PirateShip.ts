import type { CargoResourceId, GridPoint, ShipModel, ShipStats } from '../core/types'
import { Ship } from './Ship'

interface PirateShipOptions {
  id: number
  name: string
  tile: GridPoint
  cargo: CargoResourceId[]
  gold: number
  stats: ShipStats
  influenceRadius: number
  destinationPortId: number
  turnsUntilMove: number
  model: ShipModel
}

export class PirateShip extends Ship {
  influenceRadius: number
  destinationPortId: number
  turnsUntilMove: number

  constructor(options: PirateShipOptions) {
    super({
      id: options.id,
      name: options.name,
      group: options.model.group,
      hull: options.model.hull,
      tile: options.tile,
      cargoCapacity: options.cargo.length,
      cargo: options.cargo,
      gold: options.gold,
      stats: options.stats,
    })
    this.influenceRadius = options.influenceRadius
    this.destinationPortId = options.destinationPortId
    this.turnsUntilMove = options.turnsUntilMove
  }
}
