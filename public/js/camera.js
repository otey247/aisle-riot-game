import * as T from '/engine/three.module.js'
import { bounds, buildRect } from './world.js'
const margin = 0.14
function obstacleBox(rect, height) {
  return new T.Box3(
    new T.Vector3(
      rect.x - rect.w / 2 - margin,
      -0.18,
      rect.z - rect.l / 2 - margin,
    ),
    new T.Vector3(
      rect.x + rect.w / 2 + margin,
      height + margin,
      rect.z + rect.l / 2 + margin,
    ),
  )
}
const perimeter = []
for (const sign of [-1, 1]) {
  perimeter.push(
    { x: sign * 32.9, z: 0, w: 0.5, l: 66 },
    { x: 0, z: sign * 32.9, w: 66, l: 0.5 },
  )
}
const storeObstacles = [...bounds, ...perimeter].map((r) =>
  obstacleBox(r, r.h ?? 8.8),
)
const toward = new T.Vector3(),
  hit = new T.Vector3(),
  ray = new T.Ray()
function clearFraction(pivot, endpoint, obstacles) {
  toward.subVectors(endpoint, pivot)
  const length = toward.length()
  if (length < 0.01) return 1
  ray.set(pivot, toward.divideScalar(length))
  let nearest = length
  for (const box of obstacles) {
    if (box.containsPoint(pivot)) continue
    if (ray.intersectBox(box, hit))
      nearest = Math.min(
        nearest,
        Math.max(0.035, pivot.distanceTo(hit) - 0.035),
      )
  }
  return Math.min(1, nearest / length)
}

export class ShoulderCamera {
  constructor() {
    this.position = new T.Vector3()
    this.initial = true
    this.mode = {
      distance: 2.59,
      side: 1.02,
      height: 1.66,
      focus: 5.25,
      fov: 55,
    }
  }
  frame(camera, shopper, look, settings, pieces, dt) {
    const driving = look.driving,
      aiming = look.aim && !driving
    const desired = driving
      ? { distance: 2.59, side: 1.02, height: 1.66, focus: 5.25, fov: 55 }
      : aiming
        ? { distance: 1.51, side: 0.68, height: 1.47, focus: 7.1, fov: 47 }
        : { distance: 1.98, side: 0.76, height: 1.55, focus: 5.8, fov: 53 }
    if (driving && this.lastYaw !== undefined && !this.initial) {
      const delta = look.yaw - this.lastYaw
      const turn =
        Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) /
        Math.max(0.008, dt)
      desired.distance += 0.26 * Math.min(1, turn / 1.9)
    }
    this.lastYaw = look.yaw
    if (look.building) {
      desired.distance = 3.12
      desired.height = 2.02
    }
    desired.side *= settings.shoulder * Math.min(1, camera.aspect * 0.92)
    const transition = this.initial ? 1 : 1 - Math.exp(-8 * dt)
    for (const key of Object.keys(desired))
      this.mode[key] = T.MathUtils.lerp(
        this.mode[key],
        desired[key],
        transition,
      )
    const { distance, side, height, focus, fov } = this.mode
    const forward = new T.Vector3(Math.sin(look.yaw), 0, -Math.cos(look.yaw))
    const right = new T.Vector3(Math.cos(look.yaw), 0, Math.sin(look.yaw))
    const pivot = shopper.position.clone().add(new T.Vector3(0, 1.38, 0))
    const pitch = look.pitch
    const rear = pivot
      .clone()
      .addScaledVector(forward, -distance * Math.cos(pitch))
    rear.y += height - 1.38 + Math.sin(pitch) * distance
    const destination = rear.clone().addScaledVector(right, side)
    const obstacles = pieces.length
      ? [
          ...storeObstacles,
          ...pieces.map((b) =>
            obstacleBox(
              buildRect(b),
              b.kind === 'house' ? 2.5 : b.kind === 'tent' ? 2.17 : 1.0,
            ),
          ),
        ]
      : storeObstacles
    const full = clearFraction(pivot, destination, obstacles)
    if (full < 0.84) {
      const centered = clearFraction(pivot, rear, obstacles)
      if (centered > full + 0.13)
        destination.lerp(rear, Math.min(1, (centered - full) * 1.6))
    }
    destination.lerpVectors(
      pivot,
      destination,
      clearFraction(pivot, destination, obstacles),
    )
    if (this.initial || this.position.distanceTo(destination) > 8) {
      this.position.copy(destination)
      this.initial = false
    } else
      this.position.lerp(
        destination,
        1 - Math.exp(-dt * (full < 0.9 ? 26 : 15)),
      )
    // Recheck the smoothed boom, including the path between opposite shoulders.
    this.position.lerpVectors(
      pivot,
      this.position,
      clearFraction(pivot, this.position, obstacles),
    )
    camera.position.copy(this.position)
    const target = pivot.clone().addScaledVector(forward, focus)
    target.y -= 0.042 + Math.tan(pitch) * focus
    camera.lookAt(target)
    if (Math.abs(camera.fov - fov) > 0.015) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
  }
}
