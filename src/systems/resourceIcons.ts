import * as THREE from 'three'
import type { CargoResource, CargoResourceId, PortData } from '../core/types'
import { getResource } from './mapGeneration'

const resourceIconMarkupCache = new Map<CargoResourceId, string>()

export function createCargoIconElement(resource: CargoResource) {
  const icon = document.createElement('span')
  icon.className = 'cargo-slot__icon'
  icon.setAttribute('aria-hidden', 'true')
  icon.innerHTML = getResourceIconMarkup(resource)
  return icon
}

export function getResourceIconMarkup(resource: CargoResource) {
  const cached = resourceIconMarkupCache.get(resource.id)
  if (cached) {
    return cached
  }

  const markup = createResourceIconSvg(resource, 52)
  resourceIconMarkupCache.set(resource.id, markup)
  return markup
}

export function updatePortBubbleSprite(port: PortData) {
  const resource = getResource(port.offer.resourceId)
  const texture = createTokenTexture(resource)
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    opacity: port.isActive ? 1 : 0.35,
  })

  if (port.bubbleSprite.material instanceof THREE.SpriteMaterial) {
    port.bubbleSprite.material.dispose()
  }

  port.bubbleSprite.material = material
  port.bubbleSprite.scale.set(1.12, 1.12, 1.12)
}

export function createShipwreckTexture() {
  const size = 128
  const wreckCanvas = document.createElement('canvas')
  wreckCanvas.width = size
  wreckCanvas.height = size
  const context = wreckCanvas.getContext('2d')
  if (!context) {
    throw new Error('Canvas context not available')
  }

  context.clearRect(0, 0, size, size)
  context.strokeStyle = '#6a3d25'
  context.lineWidth = 12
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(22, 88)
  context.lineTo(50, 62)
  context.lineTo(84, 92)
  context.lineTo(108, 70)
  context.stroke()

  context.strokeStyle = '#2b1e19'
  context.lineWidth = 8
  context.beginPath()
  context.moveTo(56, 34)
  context.lineTo(72, 88)
  context.moveTo(40, 46)
  context.lineTo(88, 78)
  context.stroke()

  const texture = new THREE.CanvasTexture(wreckCanvas)
  texture.needsUpdate = true
  return texture
}

function createTokenTexture(resource: CargoResource) {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  if (!context) {
    throw new Error('Canvas context not available')
  }

  context.clearRect(0, 0, size, size)
  context.fillStyle = 'rgba(12, 40, 54, 0.72)'
  context.beginPath()
  context.roundRect(8, 12, size - 16, size - 24, 28)
  context.fill()

  context.fillStyle = colorMix(resource.color, '#ffffff', 0.18)
  context.beginPath()
  context.arc(size / 2, size / 2, 34, 0, Math.PI * 2)
  context.fill()

  context.lineWidth = 8
  context.strokeStyle = resource.accent
  context.stroke()

  context.fillStyle = resource.accent
  context.font = 'bold 28px Trebuchet MS'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(resource.shortLabel, size / 2, size / 2)

  const texture = new THREE.CanvasTexture(canvas)
  texture.needsUpdate = true
  return texture
}

function createResourceIconSvg(resource: CargoResource, size: number) {
  const background = colorMix(resource.color, '#ffffff', 0.18)
  return `
    <svg viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg" role="img" focusable="false">
      <circle cx="${size / 2}" cy="${size / 2}" r="${size * 0.44}" fill="${background}" stroke="${resource.accent}" stroke-width="${size * 0.08}" />
      <text x="50%" y="53%" dominant-baseline="middle" text-anchor="middle" font-family="Trebuchet MS, Segoe UI, sans-serif" font-size="${size * 0.24}" font-weight="700" fill="${resource.accent}">${resource.shortLabel}</text>
    </svg>
  `.trim()
}

function colorMix(base: string, mixWith: string, ratio: number) {
  const [r1, g1, b1] = hexToRgb(base)
  const [r2, g2, b2] = hexToRgb(mixWith)
  const mix = (a: number, b: number) => Math.round(a * (1 - ratio) + b * ratio)
  return `rgb(${mix(r1, r2)}, ${mix(g1, g2)}, ${mix(b1, b2)})`
}

function hexToRgb(hex: string) {
  const normalized = hex.replace('#', '')
  const expanded = normalized.length === 3 ? normalized.split('').map((char) => char + char).join('') : normalized
  const value = Number.parseInt(expanded, 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255] as const
}
