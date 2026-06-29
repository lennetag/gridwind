import * as THREE from 'three'
import { PLAYER_CONFIG, PIRATE_CONFIG } from '../config/gameConfig'
import { directionToRotation, tileToWorld } from '../core/grid'
import { randomFloat, randomInt } from '../core/random'
import type { CargoResourceId, GridPoint, ShipModel, ShipStats } from '../core/types'
import { getPirateResourcePool } from './mapGeneration'
import { PlayerShip } from '../entities/PlayerShip'
import { PirateShip } from '../entities/PirateShip'

const woodMaterial = new THREE.MeshToonMaterial({ color: '#a86d42' })
const sailMaterial = new THREE.MeshToonMaterial({ color: '#fff7ef' })
const accentMaterial = new THREE.MeshToonMaterial({ color: '#efb22d' })

export function createShipSelectionIndicator() {
  const indicator = new THREE.Group()

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.06, 8, 28),
    new THREE.MeshBasicMaterial({
      color: '#fff5a8',
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
    }),
  )
  ring.rotation.x = Math.PI / 2
  indicator.add(ring)

  const diamondGeometry = new THREE.CylinderGeometry(0, 0.1, 0.24, 4)
  const diamondMaterial = new THREE.MeshBasicMaterial({
    color: '#fff9d6',
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
  })

  for (let index = 0; index < 4; index += 1) {
    const marker = new THREE.Mesh(diamondGeometry, diamondMaterial)
    const angle = (index / 4) * Math.PI * 2
    marker.position.set(Math.cos(angle) * 0.88, 0.02, Math.sin(angle) * 0.88)
    marker.rotation.y = angle
    indicator.add(marker)
  }

  indicator.visible = false
  return indicator
}

export function createShip(): ShipModel {
  const group = new THREE.Group()
  const hull = new THREE.Group()
  group.add(hull)

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.24, 1.12), woodMaterial)
  base.castShadow = true
  hull.add(base)

  const prowShape = new THREE.Shape()
  prowShape.moveTo(-0.34, -0.24)
  prowShape.lineTo(0.34, -0.24)
  prowShape.lineTo(0, 0.24)
  prowShape.closePath()

  const prow = new THREE.Mesh(
    new THREE.ExtrudeGeometry(prowShape, { depth: 0.28, bevelEnabled: false }),
    woodMaterial,
  )
  prow.rotation.x = Math.PI / 2
  prow.position.set(0, 0.12, 0.56)
  prow.castShadow = true
  hull.add(prow)

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.08, 0.58), accentMaterial)
  stripe.position.y = 0.17
  hull.add(stripe)

  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.04, 0.72), woodMaterial)
  deck.position.y = 0.14
  deck.castShadow = true
  hull.add(deck)

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.4, 6), woodMaterial)
  mast.position.y = 0.82
  mast.castShadow = true
  group.add(mast)

  const sailShape = new THREE.Shape()
  sailShape.moveTo(0, 0.35)
  sailShape.lineTo(0, 1.3)
  sailShape.lineTo(0.62, 0.98)
  sailShape.lineTo(0.54, 0.42)
  sailShape.closePath()

  const sail = new THREE.Mesh(
    new THREE.ExtrudeGeometry(sailShape, { depth: 0.04, bevelEnabled: false }),
    sailMaterial,
  )
  sail.position.set(0.02, 0, -0.02)
  sail.castShadow = true
  group.add(sail)

  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.02), accentMaterial)
  flag.position.set(0.18, 1.46, 0)
  group.add(flag)

  group.rotation.y = Math.PI / 4

  return { group, hull }
}

export function createPirateShipModel(): ShipModel {
  const model = createShip()
  const hullMaterial = new THREE.MeshToonMaterial({ color: '#5f1f1f' })
  const trimMaterial = new THREE.MeshToonMaterial({ color: '#b22626' })
  const sailAltMaterial = new THREE.MeshToonMaterial({ color: '#1d1b1b' })

  model.group.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) {
      return
    }

    if (child.geometry instanceof THREE.BoxGeometry || child.geometry instanceof THREE.ConeGeometry) {
      child.material = hullMaterial
    }
  })

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.07, 0.65), trimMaterial)
  stripe.position.y = 0.18
  model.hull.add(stripe)

  const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.04), trimMaterial)
  emblem.position.set(0, 0.46, 0.6)
  model.group.add(emblem)

  for (const child of model.group.children) {
    if (child instanceof THREE.Mesh && child.geometry instanceof THREE.ExtrudeGeometry) {
      child.material = sailAltMaterial
    }
  }

  return model
}

export function createInitialPlayerShip(tile: GridPoint) {
  return createPlayerShip({
    id: 0,
    name: PLAYER_CONFIG.defaultName,
    tile,
    cargo: [],
    gold: PLAYER_CONFIG.startingGold,
    stats: {
      cannonPower: PLAYER_CONFIG.stats.cannonPower,
      boardingPower: PLAYER_CONFIG.stats.boardingPower,
      hullStrength: PLAYER_CONFIG.stats.hullStrength,
      maxHullStrength: PLAYER_CONFIG.stats.hullStrength,
      courage: PLAYER_CONFIG.stats.courage,
      fireAccuracy: PLAYER_CONFIG.stats.fireAccuracy,
    },
    model: createShip(),
  })
}

export function createPlayerShip(options: {
  id: number
  name: string
  tile: GridPoint
  cargo: CargoResourceId[]
  gold: number
  stats: ShipStats
  model: ShipModel
}) {
  const indicator = createShipSelectionIndicator()
  options.model.group.add(indicator)
  options.model.group.traverse((child) => {
    child.userData.shipSelectable = options.id
  })

  const position = tileToWorld(options.tile.x, options.tile.y)
  options.model.group.position.copy(position)
  options.model.group.position.y = 0.62
  options.model.group.rotation.y = Math.PI / 4

  return new PlayerShip({
    ...options,
    selectionIndicator: indicator,
  })
}

export function createPirateStats(): ShipStats {
  return {
    cannonPower: randomInt(PIRATE_CONFIG.cannonPowerMin, PIRATE_CONFIG.cannonPowerMax),
    boardingPower: randomInt(0, PIRATE_CONFIG.boardingPowerMax),
    hullStrength: PIRATE_CONFIG.hullStrength,
    maxHullStrength: PIRATE_CONFIG.hullStrength,
    courage: randomFloat(PIRATE_CONFIG.courageMin, PIRATE_CONFIG.courageMax),
    fireAccuracy: randomFloat(PIRATE_CONFIG.fireAccuracyMin, PIRATE_CONFIG.fireAccuracyMax),
  }
}

export function createPirateCargo() {
  const count = Math.floor(Math.random() * (PIRATE_CONFIG.maxResources + 1))
  const pirateResourcePool = getPirateResourcePool()
  return Array.from({ length: count }, () => pirateResourcePool[Math.floor(Math.random() * pirateResourcePool.length)].id)
}

export function applyShipHeadingToDestination(group: THREE.Group, shipTile: GridPoint, destinationTile: GridPoint) {
  const dx = THREE.MathUtils.clamp(destinationTile.x - shipTile.x, -1, 1)
  const dy = THREE.MathUtils.clamp(destinationTile.y - shipTile.y, -1, 1)
  if (dx !== 0 || dy !== 0) {
    group.rotation.y = directionToRotation(dx, dy)
  }
}

export function createPirateShip(options: {
  id: number
  name: string
  tile: GridPoint
  cargo: CargoResourceId[]
  gold: number
  stats: ShipStats
  influenceRadius: number
  destinationPortId: number
  turnsUntilMove: number
}) {
  const model = createPirateShipModel()
  model.group.position.copy(tileToWorld(options.tile.x, options.tile.y))
  model.group.position.y = 0.62
  model.group.rotation.y = Math.PI
  model.group.traverse((child) => {
    child.userData.pirateShipId = options.id
  })

  const pirate = new PirateShip({
    ...options,
    model,
  })
  pirate.heading = Math.PI
  return pirate
}
