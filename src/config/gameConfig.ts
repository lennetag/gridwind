export const WORLD_CONFIG = {
  mapSize: 40,
  tileSpacing: 1.36,
  tileSurface: 1.42,
  islandSizes: [4, 8, 12] as const,
  islandCount: 12,
} as const

export const PLAYER_CONFIG = {
  startingMovementPoints: 250,
  startingCargoCapacity: 10,
  startingGold: 0,
  defaultName: 'Brinehound',
  stats: {
    cannonPower: 10,
    boardingPower: 5,
    hullStrength: 20,
    courage: 0.7,
    fireAccuracy: 0.7,
  },
} as const

export const PIRATE_CONFIG = {
  shipCount: 4,
  influenceRadius: 3,
  moveTurnMin: 2,
  moveTurnMax: 5,
  maxGold: 20,
  maxResources: 5,
  cannonPowerMin: 5,
  cannonPowerMax: 15,
  boardingPowerMax: 5,
  hullStrength: 20,
  courageMin: 0.35,
  courageMax: 0.9,
  fireAccuracyMin: 0.4,
  fireAccuracyMax: 0.85,
  names: {
    base: 'Corsair',
    capturedSuffix: 'Prize',
  },
} as const

export const PORT_CONFIG = {
  restockMovementThreshold: 50,
  clearanceRadius: 6,
  offerQuantityMin: 1,
  offerQuantityMax: 5,
} as const

export const CAMERA_CONFIG = {
  baseFrustum: 32,
  minFrustum: 14,
  maxFrustum: 54,
  touchDragThreshold: 12,
} as const

export const UI_CONFIG = {
  title: 'Isles of the Gridwind',
  battleTitle: 'Boarding Action',
  cargoHint: 'Hover or click a slot to inspect it. Click a port while berthed beside it to manage cargo.',
  portTradeHint: 'Click goods to move them between the port, your hold, and the sell-back tray.',
  pathColorValid: '#e54848',
  pathColorInvalid: '#ff8d72',
} as const
