import { PORT_CONFIG } from '../config/gameConfig'
import { isPortTradeAdjacent } from '../core/grid'
import type { PortData, PortMarketDraft } from '../core/types'
import type { PlayerShip } from '../entities/PlayerShip'
import { getPortResourcePool } from './mapGeneration'
import { updatePortBubbleSprite } from './resourceIcons'

export class PortMarketSystem {
  createDraft(port: PortData, activeShip: PlayerShip): PortMarketDraft {
    return {
      offer: Array.from({ length: port.offer.quantity }, () => port.offer.resourceId),
      vessel: activeShip.cargo.map((resourceId) => ({ resourceId, origin: 'ship' as const })),
      sellback: [],
    }
  }

  acceptTrade(port: PortData, draft: PortMarketDraft, activeShip: PlayerShip) {
    const hasTradeChanges = draft.sellback.length > 0 || draft.vessel.some((entry) => entry.origin === 'port')

    activeShip.cargo = draft.vessel.map((entry) => entry.resourceId)
    activeShip.gold += draft.sellback.length

    if (draft.offer.length === 0) {
      this.refreshPortOffer(port)
    } else {
      port.offer = {
        resourceId: draft.offer[0],
        quantity: draft.offer.length,
      }
      updatePortBubbleSprite(port)
    }

    if (hasTradeChanges) {
      this.markPortAsTraded(port)
    }
  }

  movePortOfferToVessel(draft: PortMarketDraft, activeShip: PlayerShip, index: number) {
    if (draft.vessel.length >= activeShip.cargoCapacity) {
      return
    }

    const [resourceId] = draft.offer.splice(index, 1)
    if (resourceId) {
      draft.vessel.push({ resourceId, origin: 'port' })
    }
  }

  moveVesselSelection(draft: PortMarketDraft, index: number) {
    const [removed] = draft.vessel.splice(index, 1)
    if (!removed) {
      return
    }

    if (removed.origin === 'port') {
      draft.offer.push(removed.resourceId)
    } else {
      draft.sellback.push(removed)
    }
  }

  moveSellbackToVessel(draft: PortMarketDraft, activeShip: PlayerShip, index: number) {
    if (draft.vessel.length >= activeShip.cargoCapacity) {
      return
    }

    const [entry] = draft.sellback.splice(index, 1)
    if (entry) {
      draft.vessel.push(entry)
    }
  }

  advancePortCooldowns(ports: PortData[], allShipTiles: { x: number; y: number }[]) {
    for (const port of ports) {
      if (port.isActive) {
        continue
      }

      port.movementSpentSinceTrade += 1

      if (!allShipTiles.some((tile) =>
        Math.abs(tile.x - port.tile.x) <= PORT_CONFIG.clearanceRadius &&
        Math.abs(tile.y - port.tile.y) <= PORT_CONFIG.clearanceRadius,
      )) {
        port.hasClearedNearbyShips = true
      }

      if (port.movementSpentSinceTrade > PORT_CONFIG.restockMovementThreshold && port.hasClearedNearbyShips) {
        port.isActive = true
        port.movementSpentSinceTrade = 0
        port.hasClearedNearbyShips = false
        updatePortBubbleSprite(port)
      }
    }
  }

  currentActivePortIsAdjacent(port: PortData | null, activeShip: PlayerShip) {
    return Boolean(port && isPortTradeAdjacent(activeShip.tile, port.tile))
  }

  private markPortAsTraded(port: PortData) {
    port.isActive = false
    port.movementSpentSinceTrade = 0
    port.hasClearedNearbyShips = false
    updatePortBubbleSprite(port)
  }

  private refreshPortOffer(port: PortData) {
    const resourcePool = getPortResourcePool()
    const nextResource = resourcePool[Math.floor(Math.random() * resourcePool.length)]
    port.offer = {
      resourceId: nextResource.id,
      quantity: PORT_CONFIG.offerQuantityMin + Math.floor(Math.random() * PORT_CONFIG.offerQuantityMax),
    }
    updatePortBubbleSprite(port)
  }
}
