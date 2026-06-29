import { PIRATE_CONFIG } from '../config/gameConfig'
import { shuffle } from '../core/random'
import type { BattleState, GridPoint } from '../core/types'
import type { PlayerShip } from '../entities/PlayerShip'
import type { PirateShip } from '../entities/PirateShip'
import { createPlayerShip } from './shipFactory'

export class CombatSystem {
  battleState: BattleState | null = null

  formatBattleStats(stats: PlayerShip['stats']) {
    return [
      `Cannons: ${stats.cannonPower}`,
      `Boarding: ${stats.boardingPower}`,
      `Hull: ${Math.max(0, Math.ceil(stats.hullStrength))}/${stats.maxHullStrength}`,
      `Courage: ${Math.round(stats.courage * 100)}%`,
      `Accuracy: ${Math.round(stats.fireAccuracy * 100)}%`,
    ].join('<br>')
  }

  loseRandomCargo(playerShip: PlayerShip, ratio: number) {
    const lossCount = Math.ceil(playerShip.cargo.length * ratio)
    const shuffled = shuffle(playerShip.cargo.map((resourceId, index) => ({ resourceId, index })))
    const lostIndexes = new Set(shuffled.slice(0, lossCount).map((entry) => entry.index))
    playerShip.cargo = playerShip.cargo.filter((_resourceId, index) => !lostIndexes.has(index))
  }

  handleBattleAction(
    action: 'flee' | 'fire' | 'board',
    playerShip: PlayerShip,
    pirate: PirateShip,
    playerShips: PlayerShip[],
    pirateShips: PirateShip[],
  ) {
    playerShip.engagedPirateIdsThisOrder.add(pirate.id)

    if (action === 'flee') {
      this.loseRandomCargo(playerShip, 0.5)
      return
    }

    if (action === 'fire') {
      const playerDamage = playerShip.stats.cannonPower * playerShip.stats.fireAccuracy
      const pirateDamage = pirate.stats.cannonPower * pirate.stats.fireAccuracy
      pirate.stats.hullStrength -= playerDamage
      playerShip.stats.hullStrength -= pirateDamage

      if (pirate.stats.hullStrength <= 0) {
        pirate.markSinking()
      }
      if (playerShip.stats.hullStrength <= 0) {
        playerShip.markSinking()
        playerShip.moving = false
      }
      return
    }

    const playerScore = playerShip.stats.courage * playerShip.stats.boardingPower
    const pirateScore = pirate.stats.courage * pirate.stats.boardingPower

    if (playerScore > pirateScore) {
      const capturedShip = createPlayerShip({
        id: playerShips.reduce((maxId, shipEntry) => Math.max(maxId, shipEntry.id), 0) + 1,
        name: `${pirate.name} ${PIRATE_CONFIG.names.capturedSuffix}`,
        tile: { ...pirate.tile },
        cargo: [...pirate.cargo],
        gold: pirate.gold,
        stats: {
          ...pirate.stats,
          hullStrength: Math.max(1, pirate.stats.hullStrength),
        },
        model: { group: pirate.group, hull: pirate.hull },
      })

      playerShips.push(capturedShip)
      const pirateIndex = pirateShips.findIndex((entry) => entry.id === pirate.id)
      if (pirateIndex >= 0) {
        pirateShips.splice(pirateIndex, 1)
      }
      return
    }

    playerShip.gold = 0
    playerShip.cargo = []
    playerShip.stats.hullStrength = Math.max(1, playerShip.stats.hullStrength * 0.5)
  }

  updateSinkingShip(shipEntry: PlayerShip | PirateShip, delta: number) {
    shipEntry.sinkingProgress = Math.min(shipEntry.sinkingProgress + delta * 0.8, 1)
    shipEntry.group.rotation.z += delta * 0.7
    shipEntry.group.rotation.x += delta * 0.15
    return shipEntry.sinkingProgress >= 1
  }

  finalizeSunkShip(shipEntry: PlayerShip | PirateShip, addShipwreck: (tile: GridPoint) => void) {
    if (shipEntry.isSunk) {
      return
    }

    shipEntry.isSunk = true
    shipEntry.isSinking = false
    shipEntry.group.visible = false
    addShipwreck(shipEntry.tile)
  }
}
