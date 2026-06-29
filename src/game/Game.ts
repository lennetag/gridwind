import * as THREE from 'three'
import { CAMERA_CONFIG, PIRATE_CONFIG, UI_CONFIG, WORLD_CONFIG } from '../config/gameConfig'
import { canMoveTo, directionToRotation, inBounds, isPortTradeAdjacent, key, manhattanDistance, neighbors, tileToWorld } from '../core/grid'
import { easeInOut } from '../core/random'
import type {
  BattleState,
  GridPoint,
  PirateOverlay,
  PortData,
  PortMarketDraft,
  ShipwreckData,
  TileData,
  WakeParticle,
  WaterTile,
} from '../core/types'
import { PlayerShip } from '../entities/PlayerShip'
import { PirateShip } from '../entities/PirateShip'
import { CombatSystem } from '../systems/CombatSystem'
import { PortMarketSystem } from '../systems/PortMarketSystem'
import { findPath } from '../systems/pathfinding'
import { createPorts, findOpenWaterTile, findPirateSpawnTile, generateMap, getResource } from '../systems/mapGeneration'
import { createCargoIconElement, createShipwreckTexture, updatePortBubbleSprite } from '../systems/resourceIcons'
import { createInitialPlayerShip, createPirateCargo, createPirateShip, createPirateStats } from '../systems/shipFactory'
import { buildWorld } from '../systems/worldBuilder'
import { UIController } from '../ui/UIController'

interface PathPreview {
  group: THREE.Group
  segments: THREE.InstancedMesh
  markers: THREE.InstancedMesh
  destination: THREE.Mesh
  segmentMaterial: THREE.MeshToonMaterial
  markerMaterial: THREE.MeshToonMaterial
}

interface SelectionState {
  vesselMode: boolean
  activePlayerShipId: number
  selectedPirateId: number | null
  hoveredTile: GridPoint | null
  previewPath: GridPoint[]
  previewCost: number
  previewValid: boolean
  activePortId: number | null
  portDialogOpen: boolean
  marketDraft: PortMarketDraft | null
  battleOverlayOpen: boolean
  battleState: BattleState | null
}

export class Game {
  private readonly ui: UIController
  private readonly scene = new THREE.Scene()
  private readonly renderer: THREE.WebGLRenderer
  private readonly camera = new THREE.OrthographicCamera()
  private readonly worldRoot = new THREE.Group()
  private readonly map: TileData[][]
  private readonly ports: PortData[]
  private readonly portsById: Map<number, PortData>
  private readonly waterTiles: WaterTile[] = []
  private readonly bobbingPortSprites: THREE.Sprite[] = []
  private readonly pathPreview: PathPreview
  private readonly pirateInfluenceOverlay: PirateOverlay
  private readonly wakeParticles: WakeParticle[] = []
  private readonly wakeAnchor = new THREE.Group()
  private readonly wreckRoot = new THREE.Group()
  private readonly shipwrecks: ShipwreckData[] = []
  private readonly playerShips: PlayerShip[]
  private readonly pirateShips: PirateShip[]
  private readonly selectionState: SelectionState
  private readonly moveQueue: GridPoint[] = []
  private readonly combatSystem = new CombatSystem()
  private readonly portMarketSystem = new PortMarketSystem()
  private readonly raycaster = new THREE.Raycaster()
  private readonly pointerNdc = new THREE.Vector2()
  private readonly seaPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  private readonly planeHit = new THREE.Vector3()
  private readonly projectedPoint = new THREE.Vector3()
  private readonly cameraFocus = new THREE.Vector3(0, 0, 0)
  private readonly cameraOffset = new THREE.Vector3(24, 24, 24)
  private readonly pointerPositions = new Map<number, { x: number; y: number }>()
  private readonly clock = new THREE.Clock()

  private cameraFrustum: number = CAMERA_CONFIG.baseFrustum
  private suppressCanvasClick = false
  private pendingPirateTurnAdvance = false
  private movingPlayerShipId: number | null = null
  private activeTouchGesture:
    | {
        pointerIds: [number, number]
        startCenter: { x: number; y: number }
        startDistance: number
        startFocus: THREE.Vector3
        startFrustum: number
        moved: boolean
      }
    | null = null

  constructor(app: HTMLDivElement) {
    this.ui = new UIController(app)
    this.renderer = new THREE.WebGLRenderer({ antialias: true, canvas: this.ui.canvas })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap

    this.scene.background = new THREE.Color('#d7f0f7')
    this.scene.fog = new THREE.Fog('#d7f0f7', 38, 100)
    this.scene.add(this.worldRoot)

    this.map = generateMap(WORLD_CONFIG.mapSize)
    this.ports = createPorts(this.map)
    for (const port of this.ports) {
      updatePortBubbleSprite(port)
    }
    this.portsById = new Map(this.ports.map((port) => [port.id, port]))

    this.setupLights()
    buildWorld(this.map, this.worldRoot, this.waterTiles, this.ports, this.bobbingPortSprites)

    this.pathPreview = this.createPathPreview()
    this.worldRoot.add(this.pathPreview.group)

    this.pirateInfluenceOverlay = this.createPirateOverlay()
    this.worldRoot.add(this.pirateInfluenceOverlay.group)

    this.worldRoot.add(this.wakeAnchor)
    this.worldRoot.add(this.wreckRoot)

    this.playerShips = [createInitialPlayerShip(findOpenWaterTile(this.map))]
    for (const playerShip of this.playerShips) {
      this.worldRoot.add(playerShip.group)
    }

    this.pirateShips = this.createPirateShips()
    for (const pirate of this.pirateShips) {
      this.worldRoot.add(pirate.group)
    }

    this.selectionState = {
      vesselMode: false,
      activePlayerShipId: this.playerShips[0].id,
      selectedPirateId: null,
      hoveredTile: null,
      previewPath: [],
      previewCost: 0,
      previewValid: false,
      activePortId: null,
      portDialogOpen: false,
      marketDraft: null,
      battleOverlayOpen: false,
      battleState: null,
    }

    this.syncHud()
    this.registerEvents()
    this.resize()
    this.animate()
  }

  private setupLights() {
    const ambientLight = new THREE.HemisphereLight('#fff7dd', '#6ba6bc', 1.9)
    this.scene.add(ambientLight)

    const sunLight = new THREE.DirectionalLight('#fff4da', 2.2)
    sunLight.position.set(30, 36, 14)
    sunLight.castShadow = true
    sunLight.shadow.mapSize.set(2048, 2048)
    sunLight.shadow.camera.left = -48
    sunLight.shadow.camera.right = 48
    sunLight.shadow.camera.top = 48
    sunLight.shadow.camera.bottom = -48
    this.scene.add(sunLight)

    const fillLight = new THREE.DirectionalLight('#7ed2ff', 0.65)
    fillLight.position.set(-22, 16, -18)
    this.scene.add(fillLight)
  }

  private registerEvents() {
    this.ui.canvas.addEventListener('pointermove', this.handlePointerMove)
    this.ui.canvas.addEventListener('pointerdown', this.handlePointerDown)
    this.ui.canvas.addEventListener('pointerup', this.handlePointerUp)
    this.ui.canvas.addEventListener('pointercancel', this.handlePointerUp)
    this.ui.canvas.addEventListener('wheel', this.handleCanvasWheel, { passive: false })
    this.ui.canvas.addEventListener('contextmenu', this.handleCanvasContextMenu)
    this.ui.canvas.addEventListener('gesturestart', this.preventCanvasGesture)
    this.ui.canvas.addEventListener('gesturechange', this.preventCanvasGesture)
    this.ui.canvas.addEventListener('gestureend', this.preventCanvasGesture)
    this.ui.canvas.addEventListener('click', this.handleCanvasClick)

    this.ui.closeVesselHudButton.addEventListener('click', () => this.setVesselMode(false))
    this.ui.pirateHudCloseButton.addEventListener('click', () => this.setSelectedPirate(null))
    this.ui.portDialogCloseButton.addEventListener('click', () => this.closePortDialog())
    this.ui.portDialog.addEventListener('click', (event) => {
      const target = event.target as HTMLElement
      if (target.classList.contains('port-dialog__scrim')) {
        this.closePortDialog()
      }
    })
    this.ui.portDialogAcceptButton.addEventListener('click', () => this.acceptPortOffer())
    this.ui.battleOverlayCloseButton.addEventListener('click', () => this.closeBattleOverlay())
    for (const button of this.ui.battleActionButtons) {
      button.addEventListener('click', () => {
        const action = button.dataset.action
        if (action === 'flee' || action === 'fire' || action === 'board') {
          this.handleBattleAction(action)
        }
      })
    }

    window.addEventListener('keydown', this.handleWindowKeydown)
    window.addEventListener('resize', this.resize)
  }

  private getActivePlayerShip() {
    return this.playerShips.find((ship) => ship.id === this.selectionState.activePlayerShipId && !ship.isSunk) ?? this.playerShips[0]
  }

  private getPlayerShipById(shipId: number) {
    return this.playerShips.find((ship) => ship.id === shipId) ?? null
  }

  private getPirateShipById(pirateId: number) {
    return this.pirateShips.find((pirate) => pirate.id === pirateId) ?? null
  }

  private getSelectedPirate() {
    return this.selectionState.selectedPirateId === null ? null : this.getPirateShipById(this.selectionState.selectedPirateId)
  }

  private isAnyPlayerShipMoving() {
    return this.playerShips.some((ship) => ship.moving && !ship.isSunk)
  }

  private syncPlayerSelectionIndicators() {
    for (const playerShip of this.playerShips) {
      playerShip.selectionIndicator.visible = !playerShip.isSunk && this.selectionState.vesselMode && playerShip.id === this.selectionState.activePlayerShipId
    }
  }

  private animate = () => {
    const delta = Math.min(this.clock.getDelta(), 0.05)
    const elapsed = this.clock.elapsedTime
    this.updateWater(elapsed)
    this.updatePortBubbles(elapsed)
    this.updatePlayerShips(delta, elapsed)
    this.updatePirateShips(delta, elapsed)
    this.updateWake(delta)
    this.updatePathTooltip()
    this.updatePirateOverlay()
    this.renderer.render(this.scene, this.camera)
    requestAnimationFrame(this.animate)
  }

  private updateWater(elapsed: number) {
    for (const tile of this.waterTiles) {
      tile.mesh.position.y = tile.baseY + Math.sin(elapsed * 1.35 + tile.phase) * 0.035 + Math.cos(elapsed * 0.8 + tile.phase) * 0.015
    }
  }

  private updatePortBubbles(elapsed: number) {
    for (let index = 0; index < this.bobbingPortSprites.length; index += 1) {
      const sprite = this.bobbingPortSprites[index]
      sprite.position.y = 1.95 + Math.sin(elapsed * 2 + index * 0.6) * 0.08
    }
  }

  private updatePlayerShips(delta: number, elapsed: number) {
    const movingShip = this.movingPlayerShipId === null ? null : this.getPlayerShipById(this.movingPlayerShipId)

    if (movingShip && !this.selectionState.battleOverlayOpen && !movingShip.isSunk && !movingShip.moving && this.moveQueue.length > 0) {
      const nextMove = this.moveQueue.shift()
      if (nextMove && canMoveTo(nextMove.x, nextMove.y, this.map)) {
        movingShip.moving = true
        movingShip.progress = 0
        movingShip.from.copy(movingShip.group.position)
        movingShip.to.copy(tileToWorld(nextMove.x, nextMove.y))
        movingShip.tile = nextMove
        movingShip.heading = directionToRotation(
          nextMove.x - Math.round((movingShip.from.x / WORLD_CONFIG.tileSpacing) + WORLD_CONFIG.mapSize / 2),
          nextMove.y - Math.round((movingShip.from.z / WORLD_CONFIG.tileSpacing) + WORLD_CONFIG.mapSize / 2),
        )
      } else {
        this.moveQueue.length = 0
        movingShip.movementPath = []
        this.movingPlayerShipId = null
      }
    }

    for (const playerShip of this.playerShips) {
      if (playerShip.isSunk) {
        continue
      }

      playerShip.bob += delta * 2.1

      if (playerShip.moving) {
        playerShip.progress = Math.min(playerShip.progress + delta * 2.86, 1)
        playerShip.group.position.lerpVectors(playerShip.from, playerShip.to, easeInOut(playerShip.progress))
        playerShip.wakeTimer -= delta

        if (playerShip.wakeTimer <= 0) {
          this.spawnWakeParticles(playerShip)
          playerShip.wakeTimer = 0.06
        }

        if (playerShip.progress >= 1) {
          playerShip.moving = false
          this.portMarketSystem.advancePortCooldowns(this.ports, this.getAllShipTiles())
          const battleTriggered = this.checkForPirateBattle(playerShip)
          if (battleTriggered) {
            playerShip.movementPath = [playerShip.tile, ...this.moveQueue]
          }
          if (!battleTriggered && this.moveQueue.length === 0) {
            playerShip.movementPath = []
            this.movingPlayerShipId = null
            this.resolvePendingPirateTurnAdvance()
          }
          if (this.selectionState.vesselMode) {
            this.updatePreviewForHoveredTile()
          }
          if (this.selectionState.portDialogOpen && !this.currentActivePortIsAdjacent()) {
            this.closePortDialog()
          } else if (this.selectionState.portDialogOpen) {
            this.renderPortDialog()
          }
        }
      }

      playerShip.hull.rotation.z = Math.sin(playerShip.bob) * 0.04
      playerShip.hull.rotation.x = Math.cos(playerShip.bob * 0.9) * 0.026
      playerShip.group.rotation.y = playerShip.heading
      playerShip.group.position.y = 0.62 + Math.sin(elapsed * 2.4 + playerShip.id) * 0.03 - playerShip.sinkingProgress * 0.9
      playerShip.selectionIndicator.rotation.y += delta * 1.4
      playerShip.selectionIndicator.position.y = -0.58

      if (playerShip.isSinking && this.combatSystem.updateSinkingShip(playerShip, delta)) {
        this.finalizeSunkShip(playerShip)
      }
    }
  }

  private updatePirateShips(delta: number, elapsed: number) {
    for (const pirate of this.pirateShips) {
      if (pirate.isSunk) {
        continue
      }

      pirate.bob += delta * 1.7
      pirate.hull.rotation.z = Math.sin(pirate.bob) * 0.035
      pirate.hull.rotation.x = Math.cos(pirate.bob * 0.8) * 0.02
      pirate.group.position.y = 0.62 + Math.sin(elapsed * 2.2 + pirate.id * 0.5) * 0.025 - pirate.sinkingProgress * 0.9

      if (pirate.isSinking && this.combatSystem.updateSinkingShip(pirate, delta)) {
        this.finalizeSunkShip(pirate)
      }
    }
  }

  private updateWake(delta: number) {
    for (let index = this.wakeParticles.length - 1; index >= 0; index -= 1) {
      const particle = this.wakeParticles[index]
      particle.life += delta
      const alpha = 1 - particle.life / particle.maxLife

      if (alpha <= 0) {
        this.wakeAnchor.remove(particle.mesh)
        this.wakeParticles.splice(index, 1)
        continue
      }

      particle.mesh.position.addScaledVector(particle.velocity, delta)
      const scale = 0.35 + particle.life * 1.6
      particle.mesh.scale.setScalar(scale)
      ;(particle.mesh.material as THREE.MeshBasicMaterial).opacity = alpha * 0.8
    }
  }

  private updatePathTooltip() {
    if (!this.selectionState.vesselMode || this.selectionState.previewPath.length === 0 || this.selectionState.portDialogOpen) {
      this.ui.pathTooltip.classList.add('is-hidden')
      return
    }

    const activeShip = this.getActivePlayerShip()
    const anchorTile = this.selectionState.previewPath[Math.floor(this.selectionState.previewPath.length / 2)] ?? activeShip.tile
    this.projectedPoint.copy(tileToWorld(anchorTile.x, anchorTile.y))
    this.projectedPoint.y = 1.9
    this.projectedPoint.project(this.camera)

    const x = (this.projectedPoint.x * 0.5 + 0.5) * window.innerWidth
    const y = (-this.projectedPoint.y * 0.5 + 0.5) * window.innerHeight

    this.ui.pathTooltip.style.transform = `translate(${x}px, ${y}px)`
    this.ui.pathTooltip.classList.remove('is-hidden')
  }

  private updatePirateOverlay() {
    const pirate = this.getSelectedPirate()
    if (!pirate) {
      this.pirateInfluenceOverlay.group.visible = false
      return
    }

    this.renderPirateInfluenceOverlay(pirate)
  }

  private resize = () => {
    const width = window.innerWidth
    const height = window.innerHeight
    const aspect = width / height
    this.camera.left = (-this.cameraFrustum * aspect) / 2
    this.camera.right = (this.cameraFrustum * aspect) / 2
    this.camera.top = this.cameraFrustum / 2
    this.camera.bottom = -this.cameraFrustum / 2
    this.camera.near = 0.1
    this.camera.far = 220
    this.camera.position.copy(this.cameraFocus).add(this.cameraOffset)
    this.camera.lookAt(this.cameraFocus)
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(width, height)
  }

  private handleWindowKeydown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') {
      return
    }

    if (!this.selectionState.vesselMode && !this.selectionState.portDialogOpen && this.selectionState.selectedPirateId !== null) {
      this.setSelectedPirate(null)
      return
    }

    if (!this.selectionState.vesselMode && !this.selectionState.portDialogOpen && !this.selectionState.battleOverlayOpen) {
      return
    }

    event.preventDefault()
    this.closeBattleOverlay()
    this.setVesselMode(false)
  }

  private handlePointerMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch') {
      this.updateTrackedPointer(event)

      if (this.activeTouchGesture && this.activeTouchGesture.pointerIds.includes(event.pointerId)) {
        this.updateTouchGesture()
        return
      }

      if (this.pointerPositions.size >= 2) {
        this.startTouchGesture()
      }
      return
    }

    const hoveredPort = this.selectionState.portDialogOpen ? null : this.getHoveredPort(event)
    if (hoveredPort) {
      this.ui.showCargoTooltipAtPosition(`${getResource(hoveredPort.offer.resourceId).name} at ${hoveredPort.name}`, event.clientX, event.clientY - 12)
    } else if (!this.selectionState.vesselMode) {
      this.ui.hideCargoTooltip()
    }

    if (!this.selectionState.vesselMode || this.isAnyPlayerShipMoving() || this.selectionState.portDialogOpen || this.selectionState.battleOverlayOpen) {
      return
    }

    this.selectionState.hoveredTile = this.eventToTile(event)
    this.updatePreviewForHoveredTile()
  }

  private handlePointerDown = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') {
      return
    }

    this.updateTrackedPointer(event)
    if (this.pointerPositions.size >= 2) {
      this.startTouchGesture()
    }
  }

  private handlePointerUp = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') {
      return
    }

    this.pointerPositions.delete(event.pointerId)
    if (this.activeTouchGesture?.pointerIds.includes(event.pointerId)) {
      this.suppressCanvasClick = this.suppressCanvasClick || this.activeTouchGesture.moved
      this.activeTouchGesture = null
    }
  }

  private handleCanvasWheel = (event: WheelEvent) => {
    event.preventDefault()
    if (event.ctrlKey) {
      const zoomFactor = Math.exp(event.deltaY * 0.0025)
      this.cameraFrustum = THREE.MathUtils.clamp(this.cameraFrustum * zoomFactor, CAMERA_CONFIG.minFrustum, CAMERA_CONFIG.maxFrustum)
      this.resize()
      return
    }

    this.panCameraByPixels(event.deltaX, event.deltaY, this.cameraFrustum)
  }

  private handleCanvasContextMenu = (event: MouseEvent) => {
    event.preventDefault()
  }

  private preventCanvasGesture = (event: Event) => {
    event.preventDefault()
  }

  private handleCanvasClick = (event: MouseEvent) => {
    if (this.suppressCanvasClick) {
      this.suppressCanvasClick = false
      return
    }

    if (this.isAnyPlayerShipMoving() || this.selectionState.portDialogOpen || this.selectionState.battleOverlayOpen) {
      return
    }

    const clickedPort = this.getClickedPort(event)
    const activeShip = this.getActivePlayerShip()
    if (this.selectionState.vesselMode && clickedPort && clickedPort.isActive && isPortTradeAdjacent(activeShip.tile, clickedPort.tile)) {
      this.openPortDialog(clickedPort.id)
      return
    }

    const clickedPirate = this.getClickedPirate(event)
    if (clickedPirate) {
      this.setSelectedPirate(clickedPirate.id)
      return
    }

    const clickedPlayerShip = this.getClickedPlayerShip(event)
    if (!this.selectionState.vesselMode) {
      if (clickedPlayerShip) {
        this.selectionState.activePlayerShipId = clickedPlayerShip.id
        this.setVesselMode(true)
        this.selectionState.hoveredTile = clickedPlayerShip.tile
        this.updatePreviewForHoveredTile()
      }
      return
    }

    if (clickedPlayerShip) {
      this.selectionState.activePlayerShipId = clickedPlayerShip.id
      this.syncPlayerSelectionIndicators()
      this.selectionState.hoveredTile = clickedPlayerShip.tile
      this.updatePreviewForHoveredTile()
      return
    }

    const tile = this.eventToTile(event)
    if (!tile) {
      this.clearPreview()
      return
    }

    this.selectionState.hoveredTile = tile
    this.updatePreviewForHoveredTile()
    if (this.selectionState.previewValid && this.selectionState.previewCost > 0) {
      this.confirmPreviewPath()
    }
  }

  private setVesselMode(active: boolean) {
    this.selectionState.vesselMode = active
    this.ui.setVesselMode(active)
    this.syncPlayerSelectionIndicators()

    if (!active) {
      this.selectionState.hoveredTile = null
      this.ui.hideCargoTooltip()
      this.closePortDialog()
      this.clearPreview()
    } else {
      this.setSelectedPirate(null)
      this.updatePreviewForHoveredTile()
    }

    this.syncHud()
  }

  private syncHud() {
    this.syncPlayerSelectionIndicators()
    this.ui.syncHud(this.getActivePlayerShip(), this.selectionState.vesselMode, createCargoIconElement, getResource)
  }

  private clearPreview() {
    this.selectionState.previewPath = []
    this.selectionState.previewCost = 0
    this.selectionState.previewValid = false
    this.pathPreview.group.visible = false
    this.ui.pathTooltip.classList.add('is-hidden')
  }

  private setSelectedPirate(pirateId: number | null) {
    this.selectionState.selectedPirateId = pirateId
    const pirate = this.getSelectedPirate()
    if (!pirate) {
      this.ui.syncPirateHud(null, 'none', 'Unknown')
      return
    }

    const destinationPort = this.portsById.get(pirate.destinationPortId)
    const cargoNames = pirate.cargo.length === 0 ? 'none' : pirate.cargo.map((resourceId) => getResource(resourceId).name).join(', ')
    this.ui.syncPirateHud(pirate, cargoNames, destinationPort?.name ?? 'Unknown')
  }

  private updatePreviewForHoveredTile() {
    const hoveredTile = this.selectionState.hoveredTile
    const activeShip = this.getActivePlayerShip()
    if (!hoveredTile || !this.selectionState.vesselMode || this.selectionState.portDialogOpen || activeShip.isSunk) {
      this.clearPreview()
      return
    }

    const path = findPath(activeShip.tile, hoveredTile, this.map)
    if (path.length === 0) {
      this.clearPreview()
      return
    }

    const cost = Math.max(0, path.length - 1)
    const valid = cost <= activeShip.movementPoints
    this.selectionState.previewPath = path
    this.selectionState.previewCost = cost
    this.selectionState.previewValid = valid
    this.ui.pathTooltipLabel.textContent = `${cost} MP`
    this.renderPathPreview(path, valid)
  }

  private confirmPreviewPath() {
    const activeShip = this.getActivePlayerShip()
    if (this.selectionState.previewPath.length === 0 || activeShip.isSunk) {
      return
    }

    activeShip.movementPath = [...this.selectionState.previewPath]
    activeShip.movementPoints -= this.selectionState.previewCost
    activeShip.engagedPirateIdsThisOrder.clear()
    this.moveQueue.length = 0
    this.moveQueue.push(...this.selectionState.previewPath.slice(1))
    this.movingPlayerShipId = activeShip.id
    this.pendingPirateTurnAdvance = true
    this.syncHud()
    this.clearPreview()
  }

  private eventToTile(event: MouseEvent | PointerEvent) {
    this.setPointerFromEvent(event)
    this.raycaster.setFromCamera(this.pointerNdc, this.camera)
    if (!this.raycaster.ray.intersectPlane(this.seaPlane, this.planeHit)) {
      return null
    }
    return this.worldToTile(this.planeHit)
  }

  private updateTrackedPointer(event: PointerEvent) {
    this.pointerPositions.set(event.pointerId, { x: event.clientX, y: event.clientY })
  }

  private startTouchGesture() {
    const entries = Array.from(this.pointerPositions.entries()).slice(0, 2)
    if (entries.length < 2) {
      return
    }

    const [, first] = entries[0]
    const [, second] = entries[1]
    this.activeTouchGesture = {
      pointerIds: [entries[0][0], entries[1][0]],
      startCenter: this.getTouchCenter(first, second),
      startDistance: this.getTouchDistance(first, second),
      startFocus: this.cameraFocus.clone(),
      startFrustum: this.cameraFrustum,
      moved: false,
    }
  }

  private updateTouchGesture() {
    if (!this.activeTouchGesture) {
      return
    }

    const [firstId, secondId] = this.activeTouchGesture.pointerIds
    const first = this.pointerPositions.get(firstId)
    const second = this.pointerPositions.get(secondId)
    if (!first || !second) {
      return
    }

    const center = this.getTouchCenter(first, second)
    const distance = this.getTouchDistance(first, second)
    const deltaX = center.x - this.activeTouchGesture.startCenter.x
    const deltaY = center.y - this.activeTouchGesture.startCenter.y

    if (Math.abs(deltaX) > CAMERA_CONFIG.touchDragThreshold || Math.abs(deltaY) > CAMERA_CONFIG.touchDragThreshold) {
      this.activeTouchGesture.moved = true
    }

    this.cameraFrustum = THREE.MathUtils.clamp(
      this.activeTouchGesture.startFrustum * (this.activeTouchGesture.startDistance / Math.max(distance, 1)),
      CAMERA_CONFIG.minFrustum,
      CAMERA_CONFIG.maxFrustum,
    )

    this.cameraFocus.copy(this.activeTouchGesture.startFocus)
    this.panCameraByPixels(deltaX, deltaY, this.cameraFrustum, this.activeTouchGesture.startFocus)
    this.resize()
  }

  private getTouchCenter(first: { x: number; y: number }, second: { x: number; y: number }) {
    return { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }
  }

  private getTouchDistance(first: { x: number; y: number }, second: { x: number; y: number }) {
    return Math.hypot(first.x - second.x, first.y - second.y)
  }

  private panCameraByPixels(deltaX: number, deltaY: number, frustum: number, baseFocus = this.cameraFocus) {
    const panScale = frustum / window.innerHeight
    this.camera.getWorldDirection(this.cameraOffset)
    const right = new THREE.Vector3().crossVectors(this.camera.up, this.camera.getWorldDirection(new THREE.Vector3())).normalize()
    const forward = new THREE.Vector3().crossVectors(right, new THREE.Vector3(0, 1, 0)).normalize()
    this.cameraFocus.copy(baseFocus)
    this.cameraFocus.addScaledVector(right, deltaX * panScale)
    this.cameraFocus.addScaledVector(forward, deltaY * panScale)
  }

  private worldToTile(worldPoint: THREE.Vector3) {
    const x = Math.round(worldPoint.x / WORLD_CONFIG.tileSpacing + WORLD_CONFIG.mapSize / 2)
    const y = Math.round(worldPoint.z / WORLD_CONFIG.tileSpacing + WORLD_CONFIG.mapSize / 2)
    return inBounds(x, y) ? { x, y } : null
  }

  private getClickedPlayerShip(event: MouseEvent) {
    this.setPointerFromEvent(event)
    const hits = this.raycaster.intersectObjects(this.worldRoot.children, true)
    const shipId = hits.find((hit) => hit.object.userData.shipSelectable !== undefined)?.object.userData.shipSelectable
    return shipId === undefined ? null : this.getPlayerShipById(shipId)
  }

  private getClickedPirate(event: MouseEvent) {
    this.setPointerFromEvent(event)
    const hits = this.raycaster.intersectObjects(this.worldRoot.children, true)
    const pirateId = hits.find((hit) => hit.object.userData.pirateShipId !== undefined)?.object.userData.pirateShipId
    return pirateId === undefined ? null : this.getPirateShipById(pirateId)
  }

  private getClickedPort(event: MouseEvent) {
    return this.getPortFromPointerEvent(event)
  }

  private getHoveredPort(event: PointerEvent) {
    return this.getPortFromPointerEvent(event)
  }

  private getPortFromPointerEvent(event: MouseEvent | PointerEvent) {
    this.setPointerFromEvent(event)
    const hits = this.raycaster.intersectObjects(this.worldRoot.children, true)
    const portId = hits.find((hit) => hit.object.userData.portId !== undefined)?.object.userData.portId
    return portId === undefined ? null : this.portsById.get(portId) ?? null
  }

  private setPointerFromEvent(event: MouseEvent | PointerEvent) {
    this.pointerNdc.x = (event.clientX / window.innerWidth) * 2 - 1
    this.pointerNdc.y = -(event.clientY / window.innerHeight) * 2 + 1
    this.raycaster.setFromCamera(this.pointerNdc, this.camera)
  }

  private openPortDialog(portId: number) {
    const port = this.portsById.get(portId)
    if (!port) {
      return
    }

    this.selectionState.activePortId = portId
    this.selectionState.portDialogOpen = true
    this.selectionState.marketDraft = this.portMarketSystem.createDraft(port, this.getActivePlayerShip())
    this.ui.openPortDialog()
    this.clearPreview()
    this.renderPortDialog()
  }

  private closePortDialog() {
    this.selectionState.portDialogOpen = false
    this.selectionState.activePortId = null
    this.selectionState.marketDraft = null
    this.ui.closePortDialog()
  }

  private renderPortDialog() {
    const port = this.selectionState.activePortId === null ? null : this.portsById.get(this.selectionState.activePortId)
    const draft = this.selectionState.marketDraft
    const activeShip = this.getActivePlayerShip()
    if (!port || !draft) {
      this.closePortDialog()
      return
    }

    this.ui.renderPortDialog(port.name, draft, activeShip.cargoCapacity, getResource, createCargoIconElement, {
      onOfferClick: (index) => {
        this.portMarketSystem.movePortOfferToVessel(draft, activeShip, index)
        this.renderPortDialog()
      },
      onVesselClick: (_entry, index) => {
        this.portMarketSystem.moveVesselSelection(draft, index)
        this.renderPortDialog()
      },
      onSellbackClick: (index) => {
        this.portMarketSystem.moveSellbackToVessel(draft, activeShip, index)
        this.renderPortDialog()
      },
    })
  }

  private acceptPortOffer() {
    const port = this.selectionState.activePortId === null ? null : this.portsById.get(this.selectionState.activePortId)
    const draft = this.selectionState.marketDraft
    if (!port || !draft) {
      return
    }

    this.portMarketSystem.acceptTrade(port, draft, this.getActivePlayerShip())
    this.syncHud()
    this.closePortDialog()
  }

  private currentActivePortIsAdjacent() {
    const port = this.selectionState.activePortId === null ? null : this.portsById.get(this.selectionState.activePortId) ?? null
    return this.portMarketSystem.currentActivePortIsAdjacent(port, this.getActivePlayerShip())
  }

  private createPathPreview(): PathPreview {
    const group = new THREE.Group()
    group.visible = false

    const segmentMaterial = new THREE.MeshToonMaterial({ color: UI_CONFIG.pathColorValid, transparent: true, opacity: 0.92 })
    const markerMaterial = new THREE.MeshToonMaterial({ color: UI_CONFIG.pathColorValid })
    const destinationMaterial = new THREE.MeshToonMaterial({ color: '#fff7ef' })

    const segments = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.05, WORLD_CONFIG.tileSpacing), segmentMaterial, WORLD_CONFIG.mapSize * WORLD_CONFIG.mapSize)
    segments.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    group.add(segments)

    const markers = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 14), markerMaterial, WORLD_CONFIG.mapSize * WORLD_CONFIG.mapSize)
    markers.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    group.add(markers)

    const destination = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.06, 8, 18), destinationMaterial)
    destination.rotation.x = Math.PI / 2
    destination.position.y = 0.05
    group.add(destination)

    return { group, segments, markers, destination, segmentMaterial, markerMaterial }
  }

  private createPirateOverlay(): PirateOverlay {
    const group = new THREE.Group()
    group.visible = false

    const fill = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(WORLD_CONFIG.tileSurface * 0.96, WORLD_CONFIG.tileSurface * 0.96),
      new THREE.MeshBasicMaterial({
        color: '#ff3030',
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      WORLD_CONFIG.mapSize * WORLD_CONFIG.mapSize,
    )
    fill.rotation.x = -Math.PI / 2
    group.add(fill)

    const borderSegments = new THREE.InstancedMesh(
      new THREE.BoxGeometry(WORLD_CONFIG.tileSpacing, 0.06, 0.08),
      new THREE.MeshBasicMaterial({ color: '#ff4f4f', depthWrite: false }),
      WORLD_CONFIG.mapSize * WORLD_CONFIG.mapSize * 4,
    )
    borderSegments.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    group.add(borderSegments)

    const routeSegments = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.16, 0.05, WORLD_CONFIG.tileSpacing),
      new THREE.MeshBasicMaterial({ color: UI_CONFIG.pathColorValid, transparent: true, opacity: 0.92, depthWrite: false }),
      WORLD_CONFIG.mapSize * WORLD_CONFIG.mapSize,
    )
    routeSegments.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    group.add(routeSegments)

    return { group, fill, borderSegments, routeSegments }
  }

  private renderPirateInfluenceOverlay(pirate: PirateShip) {
    const influenceTiles = this.getInfluenceTiles(pirate.tile, pirate.influenceRadius)
    const influenceKeys = new Set(influenceTiles.map((tile) => key(tile.x, tile.y)))
    const fillMatrix = new THREE.Matrix4()
    let fillCount = 0

    for (const tile of influenceTiles) {
      const world = tileToWorld(tile.x, tile.y)
      fillMatrix.makeRotationX(-Math.PI / 2)
      fillMatrix.setPosition(world.x, 0.02, world.z)
      this.pirateInfluenceOverlay.fill.setMatrixAt(fillCount, fillMatrix)
      fillCount += 1
    }

    this.pirateInfluenceOverlay.fill.count = fillCount
    this.pirateInfluenceOverlay.fill.instanceMatrix.needsUpdate = true

    const borderMatrix = new THREE.Matrix4()
    let borderCount = 0
    for (const tile of influenceTiles) {
      const world = tileToWorld(tile.x, tile.y)
      const directions: Array<[number, number, number]> = [
        [0, -1, 0],
        [0, 1, Math.PI],
        [-1, 0, Math.PI / 2],
        [1, 0, -Math.PI / 2],
      ]

      for (const [dx, dy, rotation] of directions) {
        if (influenceKeys.has(key(tile.x + dx, tile.y + dy))) {
          continue
        }
        borderMatrix.makeRotationY(rotation)
        borderMatrix.setPosition(world.x, 0.06, world.z)
        this.pirateInfluenceOverlay.borderSegments.setMatrixAt(borderCount, borderMatrix)
        borderCount += 1
      }
    }

    this.pirateInfluenceOverlay.borderSegments.count = borderCount
    this.pirateInfluenceOverlay.borderSegments.instanceMatrix.needsUpdate = true
    this.pirateInfluenceOverlay.routeSegments.count = 0
    this.pirateInfluenceOverlay.routeSegments.instanceMatrix.needsUpdate = true
    this.pirateInfluenceOverlay.group.visible = true
  }

  private renderPathPreview(path: GridPoint[], valid: boolean) {
    this.pathPreview.group.visible = true
    this.pathPreview.segmentMaterial.color.set(valid ? UI_CONFIG.pathColorValid : UI_CONFIG.pathColorInvalid)
    this.pathPreview.markerMaterial.color.set(valid ? UI_CONFIG.pathColorValid : UI_CONFIG.pathColorInvalid)

    const segmentMatrix = new THREE.Matrix4()
    const markerMatrix = new THREE.Matrix4()
    let segmentCount = 0
    let markerCount = 0

    for (let index = 1; index < path.length; index += 1) {
      const from = tileToWorld(path[index - 1].x, path[index - 1].y)
      const to = tileToWorld(path[index].x, path[index].y)
      const midpoint = from.clone().lerp(to, 0.5)
      const dx = path[index].x - path[index - 1].x
      const dy = path[index].y - path[index - 1].y

      segmentMatrix.makeRotationY(directionToRotation(dx, dy))
      segmentMatrix.setPosition(midpoint.x, 0.04, midpoint.z)
      this.pathPreview.segments.setMatrixAt(segmentCount, segmentMatrix)
      segmentCount += 1
    }

    for (const point of path) {
      const world = tileToWorld(point.x, point.y)
      markerMatrix.identity()
      markerMatrix.setPosition(world.x, 0.05, world.z)
      this.pathPreview.markers.setMatrixAt(markerCount, markerMatrix)
      markerCount += 1
    }

    this.pathPreview.segments.count = segmentCount
    this.pathPreview.markers.count = markerCount
    this.pathPreview.segments.instanceMatrix.needsUpdate = true
    this.pathPreview.markers.instanceMatrix.needsUpdate = true

    const end = tileToWorld(path[path.length - 1].x, path[path.length - 1].y)
    this.pathPreview.destination.position.copy(end)
    this.pathPreview.destination.position.y = 0.09
  }

  private spawnWakeParticles(playerShip: PlayerShip) {
    this.spawnWakeParticle(playerShip, new THREE.Vector3(-0.18, 0.02, -0.4), new THREE.Vector3(0.18, 0.02, -0.45))
    this.spawnWakeParticle(playerShip, new THREE.Vector3(0.18, 0.02, -0.4), new THREE.Vector3(-0.18, 0.02, -0.45))
  }

  private spawnWakeParticle(playerShip: PlayerShip, localOffset: THREE.Vector3, localVelocity: THREE.Vector3) {
    const particleMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.2, 0.2),
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    )
    particleMesh.rotation.x = -Math.PI / 2
    const sternOffset = localOffset.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), playerShip.heading)
    particleMesh.position.copy(playerShip.group.position).add(sternOffset)
    this.wakeAnchor.add(particleMesh)
    this.wakeParticles.push({
      mesh: particleMesh,
      life: 0,
      maxLife: 0.8,
      velocity: localVelocity.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), playerShip.heading),
    })
  }

  private createPirateShips() {
    const usedTiles = new Set<string>(this.playerShips?.map((ship) => key(ship.tile.x, ship.tile.y)) ?? [])
    const pirates: PirateShip[] = []

    for (let index = 0; index < PIRATE_CONFIG.shipCount; index += 1) {
      const tile = findPirateSpawnTile(this.map, this.ports, usedTiles, PIRATE_CONFIG.influenceRadius)
      usedTiles.add(key(tile.x, tile.y))
      const pirate = createPirateShip({
        id: index,
        name: `${PIRATE_CONFIG.names.base} ${index + 1}`,
        tile,
        cargo: createPirateCargo(),
        gold: Math.floor(Math.random() * (PIRATE_CONFIG.maxGold + 1)),
        destinationPortId: this.ports[Math.floor(Math.random() * this.ports.length)]?.id ?? 0,
        influenceRadius: PIRATE_CONFIG.influenceRadius,
        turnsUntilMove: this.randomPirateMoveDelay(),
        stats: createPirateStats(),
      })
      this.orientPirateTowardDestination(pirate)
      pirates.push(pirate)
    }

    return pirates
  }

  private randomPirateMoveDelay() {
    return PIRATE_CONFIG.moveTurnMin + Math.floor(Math.random() * (PIRATE_CONFIG.moveTurnMax - PIRATE_CONFIG.moveTurnMin + 1))
  }

  private advancePirateTurnCounters() {
    for (const pirate of this.pirateShips) {
      pirate.turnsUntilMove -= 1
      if (pirate.turnsUntilMove <= 0) {
        this.movePirateShip(pirate)
        pirate.turnsUntilMove = this.randomPirateMoveDelay()
      }
    }
    if (this.selectionState.selectedPirateId !== null) {
      this.setSelectedPirate(this.selectionState.selectedPirateId)
    }
  }

  private resolvePendingPirateTurnAdvance() {
    if (!this.pendingPirateTurnAdvance || this.selectionState.battleOverlayOpen) {
      return
    }

    this.pendingPirateTurnAdvance = false
    this.advancePirateTurnCounters()
  }

  private movePirateShip(pirate: PirateShip) {
    const destinationPort = this.portsById.get(pirate.destinationPortId)
    if (!destinationPort) {
      pirate.destinationPortId = this.choosePirateDestinationPort(pirate.destinationPortId)
      return
    }

    const approachTile = this.findPortApproachTile(destinationPort)
    const path = findPath(pirate.tile, approachTile, this.map)
    const steps = path.slice(1, pirate.influenceRadius + 1)
    const nextTile = steps.length > 0 ? steps[steps.length - 1] : pirate.tile
    pirate.tile = nextTile

    const position = tileToWorld(nextTile.x, nextTile.y)
    pirate.group.position.set(position.x, 0.62, position.z)
    this.orientPirateTowardDestination(pirate)

    if (pirate.tile.x === approachTile.x && pirate.tile.y === approachTile.y) {
      pirate.destinationPortId = this.choosePirateDestinationPort(pirate.destinationPortId)
      this.orientPirateTowardDestination(pirate)
    }
  }

  private orientPirateTowardDestination(pirate: PirateShip) {
    const destinationPort = this.portsById.get(pirate.destinationPortId)
    if (!destinationPort) {
      return
    }

    const dx = THREE.MathUtils.clamp(destinationPort.tile.x - pirate.tile.x, -1, 1)
    const dy = THREE.MathUtils.clamp(destinationPort.tile.y - pirate.tile.y, -1, 1)
    if (dx !== 0 || dy !== 0) {
      pirate.heading = directionToRotation(dx, dy)
      pirate.group.rotation.y = pirate.heading
    }
  }

  private choosePirateDestinationPort(currentPortId: number) {
    const candidates = this.ports.filter((port) => port.id !== currentPortId)
    return (candidates[Math.floor(Math.random() * candidates.length)] ?? this.ports[0]).id
  }

  private findPortApproachTile(port: PortData) {
    return neighbors(port.tile.x, port.tile.y).find((point) => canMoveTo(point.x, point.y, this.map)) ?? port.tile
  }

  private getInfluenceTiles(center: GridPoint, radius: number) {
    const tiles: GridPoint[] = []
    for (let y = center.y - radius; y <= center.y + radius; y += 1) {
      for (let x = center.x - radius; x <= center.x + radius; x += 1) {
        if (!inBounds(x, y) || !canMoveTo(x, y, this.map)) {
          continue
        }
        if (manhattanDistance(center, { x, y }) <= radius) {
          tiles.push({ x, y })
        }
      }
    }
    return tiles
  }

  private checkForPirateBattle(playerShip: PlayerShip) {
    const pirate = this.pirateShips.find((entry) => !entry.isSunk && !playerShip.engagedPirateIdsThisOrder.has(entry.id) && this.isTileInPirateInfluence(playerShip.tile, entry))
    if (!pirate) {
      return false
    }
    this.openBattleOverlay(playerShip, pirate)
    return true
  }

  private isTileInPirateInfluence(tile: GridPoint, pirate: PirateShip) {
    return manhattanDistance(tile, pirate.tile) <= pirate.influenceRadius
  }

  private openBattleOverlay(playerShip: PlayerShip, pirate: PirateShip) {
    this.selectionState.battleOverlayOpen = true
    this.selectionState.battleState = { playerShipId: playerShip.id, pirateShipId: pirate.id }
    this.ui.openBattleOverlay(
      playerShip.name,
      this.ui.formatBattleStats(playerShip.stats),
      pirate.name,
      this.ui.formatBattleStats(pirate.stats),
      'Choose how to engage.',
    )
    this.setSelectedPirate(pirate.id)
  }

  private closeBattleOverlay() {
    this.selectionState.battleOverlayOpen = false
    this.selectionState.battleState = null
    this.ui.closeBattleOverlay()
    this.resolvePendingPirateTurnAdvance()
  }

  private handleBattleAction(action: 'flee' | 'fire' | 'board') {
    const battleState = this.selectionState.battleState
    if (!battleState) {
      return
    }

    const playerShip = this.getPlayerShipById(battleState.playerShipId)
    const pirate = this.getPirateShipById(battleState.pirateShipId)
    if (!playerShip || !pirate || playerShip.isSunk || pirate.isSunk) {
      this.closeBattleOverlay()
      return
    }

    this.combatSystem.handleBattleAction(action, playerShip, pirate, this.playerShips, this.pirateShips)
    this.syncHud()
    this.setSelectedPirate(this.selectionState.selectedPirateId)
    this.closeBattleOverlay()
  }

  private finalizeSunkShip(shipEntry: PlayerShip | PirateShip) {
    this.combatSystem.finalizeSunkShip(shipEntry, (tile) => this.addShipwreck(tile))

    if (shipEntry instanceof PlayerShip && this.selectionState.activePlayerShipId === shipEntry.id) {
      const nextShip = this.playerShips.find((playerShip) => !playerShip.isSunk && playerShip.id !== shipEntry.id)
      if (nextShip) {
        this.selectionState.activePlayerShipId = nextShip.id
      }
      this.syncHud()
    }

    if (shipEntry instanceof PirateShip && this.selectionState.selectedPirateId === shipEntry.id) {
      this.setSelectedPirate(null)
    }
  }

  private addShipwreck(tile: GridPoint) {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createShipwreckTexture(),
        transparent: true,
        depthWrite: false,
      }),
    )
    const position = tileToWorld(tile.x, tile.y)
    sprite.position.set(position.x, 0.24, position.z)
    sprite.scale.set(1.25, 1.25, 1.25)
    this.wreckRoot.add(sprite)
    this.shipwrecks.push({ sprite, tile })
  }

  private getAllShipTiles() {
    return [
      ...this.playerShips.filter((ship) => !ship.isSunk).map((ship) => ship.tile),
      ...this.pirateShips.filter((ship) => !ship.isSunk).map((ship) => ship.tile),
    ]
  }
}
