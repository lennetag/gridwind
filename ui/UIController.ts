import type { CargoResource, CargoResourceId, DraftCargoEntry, PortMarketDraft, ShipStats } from '../core/types'
import type { PlayerShip } from '../entities/PlayerShip'
import type { PirateShip } from '../entities/PirateShip'
import { renderGameLayout } from './gameLayout'

interface CargoPatternOptions<T extends { resourceId: CargoResourceId }> {
  container: HTMLDivElement
  capacity: number
  entries: T[]
  filledSlotLabel: (entry: T) => string
  onFilledSlotClick?: (entry: T, index: number) => void
  allowEmptySlots: boolean
  createIcon: (resource: CargoResource) => HTMLElement
  getResource: (resourceId: CargoResourceId) => CargoResource
}

export class UIController {
  readonly canvas: HTMLCanvasElement
  readonly vesselHud: HTMLDivElement
  readonly closeVesselHudButton: HTMLButtonElement
  readonly pirateHud: HTMLDivElement
  readonly pirateHudCloseButton: HTMLButtonElement
  readonly pathTooltip: HTMLDivElement
  readonly pathTooltipLabel: HTMLSpanElement
  readonly cargoTooltip: HTMLDivElement
  readonly cargoTooltipLabel: HTMLSpanElement
  readonly portDialog: HTMLDivElement
  readonly portDialogCloseButton: HTMLButtonElement
  readonly portDialogAcceptButton: HTMLButtonElement
  readonly battleOverlay: HTMLDivElement
  readonly battleOverlayCloseButton: HTMLButtonElement
  readonly battleActionButtons: HTMLButtonElement[]

  private readonly vesselNameValue: HTMLElement
  private readonly movementPointsValue: HTMLElement
  private readonly playerCannonValue: HTMLElement
  private readonly playerBoardingValue: HTMLElement
  private readonly playerHullValue: HTMLElement
  private readonly playerCourageValue: HTMLElement
  private readonly playerAccuracyValue: HTMLElement
  private readonly cargoStripSummary: HTMLElement
  private readonly cargoSlots: HTMLDivElement
  private readonly goldValue: HTMLElement
  private readonly pirateHudTitle: HTMLElement
  private readonly pirateDestinationValue: HTMLElement
  private readonly pirateTurnsValue: HTMLElement
  private readonly pirateLootValue: HTMLElement
  private readonly pirateCannonValue: HTMLElement
  private readonly pirateBoardingValue: HTMLElement
  private readonly pirateHullValue: HTMLElement
  private readonly pirateCourageValue: HTMLElement
  private readonly pirateAccuracyValue: HTMLElement
  private readonly pirateManifest: HTMLParagraphElement
  private readonly portDialogSubtitle: HTMLParagraphElement
  private readonly portOffer: HTMLDivElement
  private readonly portVessel: HTMLDivElement
  private readonly portSellback: HTMLDivElement
  private readonly portDialogMessage: HTMLParagraphElement
  private readonly battlePlayerName: HTMLElement
  private readonly battlePlayerStats: HTMLParagraphElement
  private readonly battlePirateName: HTMLElement
  private readonly battlePirateStats: HTMLParagraphElement
  private readonly battleMessage: HTMLParagraphElement

  constructor(app: HTMLDivElement) {
    app.innerHTML = renderGameLayout()
    this.canvas = this.require('.game-canvas')
    this.vesselHud = this.require('.vessel-hud')
    this.closeVesselHudButton = this.require('.vessel-hud__close')
    this.vesselNameValue = this.require('.vessel-name-value')
    this.movementPointsValue = this.require('.movement-points-value')
    this.playerCannonValue = this.require('.player-cannon-value')
    this.playerBoardingValue = this.require('.player-boarding-value')
    this.playerHullValue = this.require('.player-hull-value')
    this.playerCourageValue = this.require('.player-courage-value')
    this.playerAccuracyValue = this.require('.player-accuracy-value')
    this.cargoStripSummary = this.require('.cargo-strip__summary')
    this.cargoSlots = this.require('.cargo-slots')
    this.goldValue = this.require('.gold-value')
    this.pathTooltip = this.require('.path-tooltip')
    this.pathTooltipLabel = this.require('.path-tooltip__label')
    this.pirateHud = this.require('.pirate-hud')
    this.pirateHudTitle = this.require('.pirate-hud__title')
    this.pirateHudCloseButton = this.require('.pirate-hud__close')
    this.pirateDestinationValue = this.require('.pirate-destination-value')
    this.pirateTurnsValue = this.require('.pirate-turns-value')
    this.pirateLootValue = this.require('.pirate-loot-value')
    this.pirateCannonValue = this.require('.pirate-cannon-value')
    this.pirateBoardingValue = this.require('.pirate-boarding-value')
    this.pirateHullValue = this.require('.pirate-hull-value')
    this.pirateCourageValue = this.require('.pirate-courage-value')
    this.pirateAccuracyValue = this.require('.pirate-accuracy-value')
    this.pirateManifest = this.require('.pirate-hud__manifest')
    this.cargoTooltip = this.require('.cargo-tooltip')
    this.cargoTooltipLabel = this.require('.cargo-tooltip__label')
    this.portDialog = this.require('.port-dialog')
    this.portDialogCloseButton = this.require('.port-dialog__close')
    this.portDialogAcceptButton = this.require('.port-dialog__accept')
    this.portDialogSubtitle = this.require('.port-dialog__subtitle')
    this.portOffer = this.require('.port-offer')
    this.portVessel = this.require('.port-vessel')
    this.portSellback = this.require('.port-sellback')
    this.portDialogMessage = this.require('.port-dialog__message')
    this.battleOverlay = this.require('.battle-overlay')
    this.battleOverlayCloseButton = this.require('.battle-overlay__close')
    this.battlePlayerName = this.require('.battle-player-name')
    this.battlePlayerStats = this.require('.battle-player-stats')
    this.battlePirateName = this.require('.battle-pirate-name')
    this.battlePirateStats = this.require('.battle-pirate-stats')
    this.battleMessage = this.require('.battle-overlay__message')
    this.battleActionButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.battle-action-button'))
  }

  setVesselMode(active: boolean) {
    this.vesselHud.classList.toggle('is-hidden', !active)
  }

  syncHud(playerShip: PlayerShip, vesselMode: boolean, createIcon: (resource: CargoResource) => HTMLElement, getResource: (resourceId: CargoResourceId) => CargoResource) {
    this.vesselNameValue.textContent = playerShip.name
    this.cargoStripSummary.textContent = `${playerShip.cargo.length} filled`
    this.goldValue.textContent = `${playerShip.gold}`
    this.playerCannonValue.textContent = `${playerShip.stats.cannonPower}`
    this.playerBoardingValue.textContent = `${playerShip.stats.boardingPower}`
    this.playerHullValue.textContent = `${Math.max(0, Math.ceil(playerShip.stats.hullStrength))}/${playerShip.stats.maxHullStrength}`
    this.playerCourageValue.textContent = `${Math.round(playerShip.stats.courage * 100)}%`
    this.playerAccuracyValue.textContent = `${Math.round(playerShip.stats.fireAccuracy * 100)}%`
    this.movementPointsValue.textContent = playerShip.movementPath.length > 0
      ? `${playerShip.movementPoints - playerShip.movementPath.length} planned`
      : `${playerShip.movementPoints} ${vesselMode ? '(awaiting course)' : ''}`.trim()

    this.renderCargoSlotPattern({
      container: this.cargoSlots,
      capacity: playerShip.cargoCapacity,
      entries: playerShip.cargo.map((resourceId) => ({ resourceId })),
      filledSlotLabel: (entry) => getResource(entry.resourceId).name,
      allowEmptySlots: true,
      createIcon,
      getResource,
    })
  }

  showCargoTooltipForElement(element: HTMLElement) {
    const label = element.dataset.label
    if (!label) {
      return
    }

    const bounds = element.getBoundingClientRect()
    this.showCargoTooltipAtPosition(label, bounds.left + bounds.width / 2, bounds.top - 8)
  }

  showCargoTooltipAtPosition(label: string, x: number, y: number) {
    this.cargoTooltipLabel.textContent = label
    this.cargoTooltip.style.transform = `translate(${x}px, ${y}px)`
    this.cargoTooltip.classList.remove('is-hidden')
  }

  hideCargoTooltip() {
    this.cargoTooltip.classList.add('is-hidden')
  }

  syncPirateHud(pirate: PirateShip | null, cargoNames: string, destinationName: string) {
    const visible = Boolean(pirate)
    this.pirateHud.classList.toggle('is-hidden', !visible)
    if (!pirate) {
      return
    }

    this.pirateHudTitle.textContent = pirate.name
    this.pirateDestinationValue.textContent = destinationName
    this.pirateTurnsValue.textContent = `${pirate.turnsUntilMove} turns`
    this.pirateLootValue.textContent = `${pirate.gold} gold`
    this.pirateCannonValue.textContent = `${pirate.stats.cannonPower}`
    this.pirateBoardingValue.textContent = `${pirate.stats.boardingPower}`
    this.pirateHullValue.textContent = `${Math.max(0, Math.ceil(pirate.stats.hullStrength))}/${pirate.stats.maxHullStrength}`
    this.pirateCourageValue.textContent = `${Math.round(pirate.stats.courage * 100)}%`
    this.pirateAccuracyValue.textContent = `${Math.round(pirate.stats.fireAccuracy * 100)}%`
    this.pirateManifest.textContent = `Cargo: ${cargoNames}`
  }

  openPortDialog() {
    this.portDialog.classList.remove('is-hidden')
    this.portDialog.setAttribute('aria-hidden', 'false')
  }

  closePortDialog() {
    this.portDialog.classList.add('is-hidden')
    this.portDialog.setAttribute('aria-hidden', 'true')
  }

  renderPortDialog(
    portName: string,
    draft: PortMarketDraft,
    shipCapacity: number,
    getResource: (resourceId: CargoResourceId) => CargoResource,
    createIcon: (resource: CargoResource) => HTMLElement,
    handlers: {
      onOfferClick: (index: number) => void
      onVesselClick: (entry: DraftCargoEntry, index: number) => void
      onSellbackClick: (index: number) => void
    },
  ) {
    this.portDialogSubtitle.textContent = portName

    this.renderCargoSlotPattern({
      container: this.portOffer,
      capacity: shipCapacity,
      entries: draft.offer.map((resourceId) => ({ resourceId })),
      filledSlotLabel: (entry) => `${getResource(entry.resourceId).name} from ${portName}`,
      onFilledSlotClick: (_entry, index) => handlers.onOfferClick(index),
      allowEmptySlots: true,
      createIcon,
      getResource,
    })

    this.renderCargoSlotPattern({
      container: this.portVessel,
      capacity: shipCapacity,
      entries: draft.vessel,
      filledSlotLabel: (entry) => entry.origin === 'port'
        ? `${getResource(entry.resourceId).name} taken from port`
        : `${getResource(entry.resourceId).name} in vessel hold`,
      onFilledSlotClick: handlers.onVesselClick,
      allowEmptySlots: true,
      createIcon,
      getResource,
    })

    this.renderCargoSlotPattern({
      container: this.portSellback,
      capacity: shipCapacity,
      entries: draft.sellback,
      filledSlotLabel: (entry) => `${getResource(entry.resourceId).name} worth 1 gold`,
      onFilledSlotClick: (_entry, index) => handlers.onSellbackClick(index),
      allowEmptySlots: true,
      createIcon,
      getResource,
    })

    const remainingCapacity = shipCapacity - draft.vessel.length
    const goldEarned = draft.sellback.length
    const takenFromPort = draft.vessel.filter((entry) => entry.origin === 'port').length
    this.portDialogMessage.textContent = `${remainingCapacity} open slot${remainingCapacity === 1 ? '' : 's'} in the hold. Trading now buys ${takenFromPort} cargo and earns ${goldEarned} gold from sell-back.`
    this.portDialogAcceptButton.disabled = false
  }

  openBattleOverlay(playerShipName: string, playerStats: string, pirateShipName: string, pirateStats: string, message: string) {
    this.battlePlayerName.textContent = playerShipName
    this.battlePlayerStats.innerHTML = playerStats
    this.battlePirateName.textContent = pirateShipName
    this.battlePirateStats.innerHTML = pirateStats
    this.battleMessage.textContent = message
    this.battleOverlay.classList.remove('is-hidden')
    this.battleOverlay.setAttribute('aria-hidden', 'false')
  }

  closeBattleOverlay() {
    this.battleOverlay.classList.add('is-hidden')
    this.battleOverlay.setAttribute('aria-hidden', 'true')
  }

  formatBattleStats(stats: ShipStats) {
    return [
      `Cannons: ${stats.cannonPower}`,
      `Boarding: ${stats.boardingPower}`,
      `Hull: ${Math.max(0, Math.ceil(stats.hullStrength))}/${stats.maxHullStrength}`,
      `Courage: ${Math.round(stats.courage * 100)}%`,
      `Accuracy: ${Math.round(stats.fireAccuracy * 100)}%`,
    ].join('<br>')
  }

  private renderCargoSlotPattern<T extends { resourceId: CargoResourceId }>(options: CargoPatternOptions<T>) {
    const { container, capacity, entries, filledSlotLabel, onFilledSlotClick, allowEmptySlots, createIcon, getResource } = options
    container.textContent = ''

    for (let index = 0; index < capacity; index += 1) {
      const slot = document.createElement('button')
      slot.type = 'button'
      slot.className = 'cargo-slot'
      const entry = entries[index]

      if (entry) {
        slot.classList.add('cargo-slot--filled')
        const resource = getResource(entry.resourceId)
        slot.append(createIcon(resource))
        slot.dataset.label = filledSlotLabel(entry)
        if (onFilledSlotClick) {
          slot.addEventListener('click', () => onFilledSlotClick(entry, index))
        } else {
          slot.disabled = true
        }
      } else if (allowEmptySlots) {
        slot.classList.add('cargo-slot--empty')
        slot.disabled = true
      } else {
        continue
      }

      slot.addEventListener('mouseenter', () => this.showCargoTooltipForElement(slot))
      slot.addEventListener('mouseleave', () => this.hideCargoTooltip())
      container.append(slot)
    }
  }

  private require<T extends HTMLElement>(selector: string) {
    const element = document.querySelector<T>(selector)
    if (!element) {
      throw new Error(`UI element not found: ${selector}`)
    }
    return element
  }
}
