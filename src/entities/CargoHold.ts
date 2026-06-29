import type { CargoResourceId } from '../core/types'

export class CargoHold {
  readonly capacity: number
  private items: CargoResourceId[]

  constructor(capacity: number, initialItems: CargoResourceId[] = []) {
    this.capacity = capacity
    this.items = [...initialItems]
  }

  get size() {
    return this.items.length
  }

  getAll() {
    return [...this.items]
  }

  setAll(items: CargoResourceId[]) {
    this.items = [...items]
  }

  add(resourceId: CargoResourceId) {
    if (this.items.length >= this.capacity) {
      return false
    }

    this.items.push(resourceId)
    return true
  }

  clear() {
    this.items = []
  }
}
