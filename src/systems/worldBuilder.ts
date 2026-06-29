import * as THREE from 'three'
import { WORLD_CONFIG } from '../config/gameConfig'
import { tileToWorld } from '../core/grid'
import { noise } from '../core/random'
import type { PortData, TileData, WaterTile } from '../core/types'
import { isCoast, isCoastalWater } from './mapGeneration'

const seaDeepMaterial = new THREE.MeshToonMaterial({ color: '#64bfe6' })
const seaMidMaterial = new THREE.MeshToonMaterial({ color: '#83d2f0' })
const seaShallowMaterial = new THREE.MeshToonMaterial({ color: '#a7e7f7' })
const foamMaterial = new THREE.MeshToonMaterial({ color: '#fffaf0' })
const sandMaterial = new THREE.MeshToonMaterial({ color: '#fff2cf' })
const grassMaterial = new THREE.MeshToonMaterial({ color: '#c7de4c' })
const grassDarkMaterial = new THREE.MeshToonMaterial({ color: '#8eb73a' })
const stoneMaterial = new THREE.MeshToonMaterial({ color: '#b5b9ad' })
const woodMaterial = new THREE.MeshToonMaterial({ color: '#a86d42' })
const accentMaterial = new THREE.MeshToonMaterial({ color: '#efb22d' })
const palmTrunkMaterial = new THREE.MeshToonMaterial({ color: '#8d633d' })
const palmLeafMaterial = new THREE.MeshToonMaterial({ color: '#4ca449' })
const birdMaterial = new THREE.MeshToonMaterial({ color: '#365464' })
const portBaseMaterial = new THREE.MeshToonMaterial({ color: '#d5944f' })
const portTrimMaterial = new THREE.MeshToonMaterial({ color: '#7a3f26' })
const portRoofMaterial = new THREE.MeshToonMaterial({ color: '#d84d39' })

export function buildWorld(
  tileMap: TileData[][],
  root: THREE.Group,
  animatedWater: WaterTile[],
  portList: PortData[],
  portSprites: THREE.Sprite[],
) {
  const board = new THREE.Mesh(
    new THREE.CylinderGeometry(WORLD_CONFIG.mapSize * WORLD_CONFIG.tileSpacing * 0.42, WORLD_CONFIG.mapSize * WORLD_CONFIG.tileSpacing * 0.44, 0.9, 8),
    new THREE.MeshToonMaterial({ color: '#f2e4ca' }),
  )
  board.rotation.y = Math.PI / 8
  board.position.y = -0.86
  board.receiveShadow = true
  root.add(board)

  const seaFloor = new THREE.Mesh(
    new THREE.CircleGeometry(WORLD_CONFIG.mapSize * WORLD_CONFIG.tileSpacing * 0.43, 48),
    new THREE.MeshBasicMaterial({ color: '#83d2f0' }),
  )
  seaFloor.rotation.x = -Math.PI / 2
  seaFloor.position.y = -0.41
  root.add(seaFloor)

  const oceanFill = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD_CONFIG.mapSize * WORLD_CONFIG.tileSpacing * 1.2, WORLD_CONFIG.mapSize * WORLD_CONFIG.tileSpacing * 1.2),
    new THREE.MeshBasicMaterial({ color: '#83d2f0' }),
  )
  oceanFill.rotation.x = -Math.PI / 2
  oceanFill.position.y = -0.3
  root.add(oceanFill)

  const waterGeometry = new THREE.BoxGeometry(WORLD_CONFIG.tileSurface, 0.24, WORLD_CONFIG.tileSurface)
  const sandGeometry = new THREE.CylinderGeometry(WORLD_CONFIG.tileSurface * 0.5, WORLD_CONFIG.tileSurface * 0.57, 0.12, 4)
  sandGeometry.rotateY(Math.PI / 4)
  const grassGeometry = new THREE.CylinderGeometry(WORLD_CONFIG.tileSurface * 0.4, WORLD_CONFIG.tileSurface * 0.52, 0.36, 4)
  grassGeometry.rotateY(Math.PI / 4)

  for (let y = 0; y < WORLD_CONFIG.mapSize; y += 1) {
    for (let x = 0; x < WORLD_CONFIG.mapSize; x += 1) {
      const tile = tileMap[y][x]
      const worldPos = tileToWorld(x, y)

      if (tile.type === 'water') {
        const coastal = isCoastalWater(tileMap, x, y)
        const waterMaterial = coastal
          ? seaShallowMaterial
          : tile.variant > 0.58
            ? seaMidMaterial
            : seaDeepMaterial

        const water = new THREE.Mesh(waterGeometry, waterMaterial)
        water.position.copy(worldPos)
        water.position.y = coastal ? -0.14 : -0.18
        water.receiveShadow = true
        root.add(water)
        animatedWater.push({
          mesh: water,
          baseY: water.position.y,
          phase: noise(x * 7.1, y * 5.3) * Math.PI * 2,
        })

        if (coastal) {
          addCoastalFoam(root, worldPos, x, y)
        } else if (tile.variant > 0.72) {
          addOpenWaterDetail(root, worldPos, x, y)
        }
        continue
      }

      const coast = isCoast(tileMap, x, y)

      const sand = new THREE.Mesh(sandGeometry, sandMaterial)
      sand.position.set(worldPos.x, coast ? 0.06 : 0.08, worldPos.z)
      if (coast) {
        sand.scale.setScalar(0.92)
      }
      sand.castShadow = true
      sand.receiveShadow = true
      root.add(sand)

      const grass = new THREE.Mesh(
        grassGeometry,
        tile.height > 1.05 ? grassDarkMaterial : grassMaterial,
      )
      grass.position.set(worldPos.x, 0.3 + tile.height * 0.14, worldPos.z)
      grass.scale.y = 0.95 + tile.height * 0.22
      grass.castShadow = true
      grass.receiveShadow = true
      root.add(grass)

      if (tile.type === 'port') {
        const port = portList.find((entry) => entry.id === tile.portId)
        if (port) {
          addPort(root, port, tile, worldPos)
          portSprites.push(port.bubbleSprite)
        }
      } else {
        decorateIslandTile(root, tile, x, y, worldPos)
      }
    }
  }
}

function addPort(root: THREE.Group, port: PortData, tile: TileData, worldPos: THREE.Vector3) {
  const portGroup = new THREE.Group()
  portGroup.position.set(worldPos.x, 0.58 + tile.height * 0.18, worldPos.z)
  portGroup.userData.portId = port.id

  const platform = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.16, 0.82), portBaseMaterial)
  platform.castShadow = true
  portGroup.add(platform)

  const warehouse = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.44, 0.54), portTrimMaterial)
  warehouse.position.y = 0.28
  warehouse.castShadow = true
  portGroup.add(warehouse)

  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.32, 4), portRoofMaterial)
  roof.position.y = 0.7
  roof.rotation.y = Math.PI / 4
  roof.castShadow = true
  portGroup.add(roof)

  const jetty = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 1.02), woodMaterial)
  jetty.position.set(0, -0.08, 0.75)
  jetty.castShadow = true
  portGroup.add(jetty)

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.84, 6), woodMaterial)
  post.position.set(-0.24, 0.48, -0.1)
  post.castShadow = true
  portGroup.add(post)

  const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.02), accentMaterial)
  pennant.position.set(-0.11, 0.76, -0.1)
  portGroup.add(pennant)

  portGroup.traverse((child) => {
    child.userData.portId = port.id
  })

  port.bubbleSprite.position.set(worldPos.x, 1.95, worldPos.z)
  port.bubbleSprite.userData.portId = port.id
  root.add(portGroup)
  root.add(port.bubbleSprite)
}

function addCoastalFoam(root: THREE.Group, worldPos: THREE.Vector3, x: number, y: number) {
  const foam = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.035, 4, 10), foamMaterial)
  foam.rotation.x = Math.PI / 2
  foam.position.set(worldPos.x + 0.1, -0.02, worldPos.z - 0.08)
  foam.scale.setScalar(0.42 + noise(x * 3.1, y * 2.7) * 0.18)
  root.add(foam)
}

function addOpenWaterDetail(root: THREE.Group, worldPos: THREE.Vector3, x: number, y: number) {
  const ripple = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.02, 4, 10), foamMaterial)
  ripple.rotation.x = Math.PI / 2
  ripple.position.set(worldPos.x - 0.08, -0.01, worldPos.z + 0.12)
  ripple.scale.setScalar(0.8 + noise(x * 2.1, y * 4.3) * 0.5)
  root.add(ripple)

  if (noise(x * 8.4, y * 6.7) > 0.82) {
    const birds = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.06), birdMaterial)
    birds.position.set(worldPos.x + 0.06, 0.65, worldPos.z - 0.14)
    birds.rotation.y = Math.PI / 4
    root.add(birds)
  }
}

function decorateIslandTile(root: THREE.Group, tile: TileData, x: number, y: number, worldPos: THREE.Vector3) {
  const seed = noise(x * 11.2, y * 9.4)
  const topY = 0.56 + tile.height * 0.18

  if (tile.height > 1 && seed > 0.72) {
    const palm = new THREE.Group()

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.82, 5), palmTrunkMaterial)
    trunk.position.y = 0.4
    trunk.rotation.z = 0.14
    trunk.castShadow = true
    palm.add(trunk)

    for (let index = 0; index < 5; index += 1) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.84, 4), palmLeafMaterial)
      leaf.position.y = 0.95
      leaf.rotation.z = Math.PI / 2.6
      leaf.rotation.y = (index / 5) * Math.PI * 2
      leaf.castShadow = true
      palm.add(leaf)
    }

    palm.position.set(worldPos.x + 0.05, topY, worldPos.z - 0.06)
    root.add(palm)
    return
  }

  if (seed > 0.46 && seed < 0.58) {
    const rocks = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17 + (seed - 0.46) * 1.6, 0), stoneMaterial)
    rocks.position.set(worldPos.x - 0.1, topY, worldPos.z + 0.08)
    rocks.rotation.set(seed * 2.5, seed * 5.3, seed * 6.4)
    rocks.castShadow = true
    root.add(rocks)
  }
}
