import * as T from '/engine/three.module.js'
import { toyWeapon } from './models.js'
import { costumeRig, warmCostumes } from './costumes.js'
import { outfitFor } from './outfits.js'
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const clamp = T.MathUtils.clamp
const restPalm = v(0.026, -0.071, -0.007)
export const loadShopper = warmCostumes

export function makeShopper(color, id, choice) {
  const outfit = outfitFor(choice).id
  const actor = new T.Group(),
    { model, bones } = costumeRig(outfit),
    gearMount = new T.Group()
  actor.add(model, gearMount)
  actor.userData = {
    bones,
    gearMount,
    gear: null,
    coat: color,
    outfit,
    phase: id * 1.73,
    speed: 0,
    hipY: bones.Pelvis.position.y,
    prev: null,
    rootInverse: new T.Matrix4(),
    rootQInv: new T.Quaternion(),
  }
  return actor
}
export function equipShopper(actor, gear) {
  const state = actor.userData
  if (state.gear === gear) return
  state.gearMount.clear()
  state.gear = gear
  if (gear) state.gearMount.add(toyWeapon(gear))
}

function rigRotation(actor, bone, desired) {
  const parent = bone.parent
    .getWorldQuaternion(new T.Quaternion())
    .premultiply(actor.userData.rootQInv)
  bone.quaternion.copy(parent.invert()).multiply(desired)
}

// Solve a bent limb in shopper space. The elbow/knee pole keeps the joint
// on its anatomical side when the grip or foot passes beneath the shoulder.
function reach(actor, upper, lower, end, target, pole) {
  upper.updateWorldMatrix(true, false)
  const joint = v()
    .setFromMatrixPosition(upper.matrixWorld)
    .applyMatrix4(actor.userData.rootInverse)
  const aim = target.clone().sub(joint)
  const upperLength = lower.position.length(),
    lowerLength = end.position.length()
  const length = clamp(
    aim.length(),
    Math.abs(upperLength - lowerLength) + 0.001,
    upperLength + lowerLength - 0.0005,
  )
  aim.normalize()
  const normal = pole.clone().sub(joint)
  normal.addScaledVector(aim, -normal.dot(aim)).normalize()
  const along =
    (upperLength * upperLength - lowerLength * lowerLength + length * length) /
    (2 * length)
  const bend = joint
    .clone()
    .addScaledVector(aim, along)
    .addScaledVector(
      normal,
      Math.sqrt(Math.max(0.00001, upperLength * upperLength - along * along)),
    )
  const tip = joint.clone().addScaledVector(aim, length)
  const swing = (rest, direction) =>
    new T.Quaternion().setFromUnitVectors(
      rest.clone().normalize(),
      direction.normalize(),
    )
  rigRotation(actor, upper, swing(lower.position, bend.clone().sub(joint)))
  rigRotation(actor, lower, swing(end.position, tip.sub(bend)))
}

export function poseShopper(actor, p, cart, dt, time, aiming) {
  const state = actor.userData,
    b = state.bones
  const delta = state.prev ? actor.position.clone().sub(state.prev) : v()
  delta.y = 0
  const distance = Math.min(0.65, delta.length())
  const speed = Math.min(8, distance / Math.max(0.008, dt))
  state.speed = T.MathUtils.lerp(state.speed, speed, 1 - Math.exp(-9 * dt))
  state.prev ??= v()
  state.prev.copy(actor.position)
  const motion = clamp(state.speed / 2.1, 0, 1)
  const run = clamp((state.speed - 3) / 3.2, 0, 1)
  const travel = delta.clone().applyAxisAngle(v(0, 1, 0), -actor.rotation.y)
  if (distance > 0.001) state.direction = Math.atan2(travel.x, -travel.z)
  state.phase += (distance * 2 * Math.PI) / (1.0 + run * 0.39)
  const step = state.phase,
    drive = !!cart,
    seat = p.car >= 0,
    gear = !!p.gear && !drive && !seat
  state.push = T.MathUtils.damp(
    state.push ?? Number(drive),
    Number(drive),
    14,
    dt,
  )
  const punch = clamp(1 - (time - p.attackAt) / 0.28, 0, 1)
  const flinch = clamp(1 - (time - p.lastHit) / 0.25, 0, 1)
  const lunge = !gear && !drive && !seat ? punch : 0
  const push = state.push
  b.Pelvis.position.y =
    state.hipY -
    0.026 -
    0.028 * push -
    0.016 * motion +
    0.023 * Math.cos(step * 2) * motion -
    (seat ? 0.22 : 0)
  b.Pelvis.position.x = Math.sin(step) * motion * 0.014
  b.Pelvis.rotation.set(
    0,
    Math.sin(step) * motion * 0.055,
    Math.sin(step) * motion * 0.022,
  )
  b.Spine.rotation.set(-0.06 - push * 0.27 - run * 0.06, 0, 0)
  b.Chest.rotation.set(
    -0.025 - push * 0.12 + flinch * 0.16 - lunge * 0.14,
    gear
      ? -0.19
      : Math.sin(step) * motion * 0.04 +
          lunge * (p.swing === 2 ? 0.24 : p.swing === 1 ? -0.24 : 0),
    0,
  )
  b.Neck.rotation.set(0.045 + push * 0.18, gear ? 0.08 : 0, 0)
  b.Head.rotation.set(push * 0.085, gear ? 0.1 : 0, 0)
  const previousYaw = state.lastYaw ?? actor.rotation.y
  const turn =
    Math.atan2(
      Math.sin(actor.rotation.y - previousYaw),
      Math.cos(actor.rotation.y - previousYaw),
    ) / Math.max(dt, 0.008)
  state.lastYaw = actor.rotation.y
  state.turn = T.MathUtils.damp(state.turn || 0, clamp(turn, -2, 2), 7, dt)
  if (p.score > (state.lastScore ?? p.score)) state.cheer = 1
  state.lastScore = p.score
  state.cheer = Math.max(0, (state.cheer || 0) - dt * 2.3)
  const cheer = Math.sin(state.cheer * Math.PI)
  b.Head.rotation.z = Math.sin(step) * motion * 0.042 + cheer * 0.11
  b.Head.rotation.x -= cheer * 0.105
  const wag =
    Math.sin(step + 0.65) * (0.035 + motion * 0.13) - state.turn * 0.19
  if (state.outfit === 'robot') {
    // The cardboard key cranks around its spindle with each stride.
    b.Tail.rotation.z = step * 0.63 + cheer * 0.7
    b.Topper.rotation.z = wag + cheer * 0.23
  } else {
    b.Tail.rotation.set(
      Math.cos(step * 2) * motion * 0.063 + cheer * 0.16,
      wag,
      0,
    )
    b.TailTip.rotation.y = wag * 0.75
    b.Topper.rotation.z = wag * 0.8 + cheer * 0.15
  }
  const blinkTime = (time + (p.id || 0) * 0.63) % 3.61
  const lid =
    blinkTime < 0.14 ? 1 - 0.94 * Math.sin((blinkTime / 0.14) * Math.PI) : 1
  b.EyeL.scale.y = b.EyeR.scale.y = lid
  actor.updateWorldMatrix(true, true)
  state.rootInverse.copy(actor.matrixWorld).invert()
  state.rootQInv.copy(actor.getWorldQuaternion(new T.Quaternion())).invert()
  for (let j = 0; j < 2; j++) {
    const side = j ? 'R' : 'L',
      sg = j ? 1 : -1,
      phase = step + j * Math.PI
    const swing = Math.sin(phase) * motion
    const lift = Math.max(0, -Math.cos(phase)) * motion
    const direction = state.direction || 0,
      span = 0.226 + run * 0.074
    const ankle = v(
      sg * 0.112 - Math.sin(direction) * span * swing,
      0.121 + lift ** 1.6 * (0.119 + 0.052 * run),
      Math.cos(direction) * span * swing + sg * (1 - motion) * 0.064 + 0.019,
    )
    if (seat) ankle.set(sg * 0.18, 0.21, -0.33)
    reach(
      actor,
      b['Thigh' + side],
      b['Shin' + side],
      b['Foot' + side],
      ankle,
      v(sg * 0.16, 0.45, -0.65),
    )
    const footQ = new T.Quaternion().setFromEuler(
      new T.Euler(-swing * 0.17 - lift * 0.09, sg * 0.075, 0),
    )
    rigRotation(actor, b['Foot' + side], footQ)
    let palm, handDirection
    if (drive) {
      palm = cart.userData.grips[j]
        .getWorldPosition(v())
        .applyMatrix4(state.rootInverse)
      handDirection = v(sg * 0.06, -0.74, -0.68)
    } else if (seat) {
      palm = v(sg * 0.16, 0.81, -0.36)
      handDirection = v(sg * 0.03, -0.63, -0.77)
    } else if (gear) {
      const ranged = p.gear === 'blaster'
      palm = j
        ? v(
            ranged ? 0.16 : 0.19,
            1.07 + (aiming ? 0.1 : 0),
            (ranged ? -0.23 : -0.345) - punch * 0.04,
          )
        : ranged
          ? v(0.12, 1.1 + (aiming ? 0.1 : 0), -0.407 - punch * 0.04)
          : v(-0.215, 0.75, -0.08)
      handDirection = j ? v(0.14, -0.82, -0.52) : v(-0.1, -0.15, -0.98)
      if (!ranged && j) {
        palm.y += punch * 0.17
        palm.z -= punch * 0.2
      }
    } else {
      const thrust =
        p.swing === 3 || (j ? p.swing === 2 : p.swing === 1) ? punch : 0
      palm = v(
        sg * (0.236 + 0.012 * motion),
        0.756 + Math.max(0, -swing) * 0.078,
        -0.077 - swing * 0.22 - thrust * 0.46,
      )
      palm.y += thrust * 0.35
      handDirection = v(sg * 0.04, -0.98, -0.14)
    }
    const palmOffset = restPalm.clone()
    palmOffset.x *= sg
    const handQ = new T.Quaternion().setFromUnitVectors(
      palmOffset.clone().normalize(),
      handDirection.normalize(),
    )
    const wrist = palm.clone().sub(palmOffset.applyQuaternion(handQ))
    reach(
      actor,
      b['UpperArm' + side],
      b['Forearm' + side],
      b['Hand' + side],
      wrist,
      v(sg * (gear ? 0.4 : 0.46), 0.98, 0.23),
    )
    rigRotation(actor, b['Hand' + side], handQ)
    b['Knuckles' + side].rotation.x = drive
      ? -0.98
      : gear || (lunge && p.swing !== 3)
        ? -0.81
        : -0.32
    if (j && gear) {
      state.gearMount.position.copy(palm).add(v(0, 0.075, 0))
      state.gearMount.rotation.set(
        p.gear === 'blaster' ? -0.035 : -punch * 0.9,
        -0.06,
        p.gear === 'bat' ? -0.15 : 0,
      )
    }
  }
  state.gearMount.visible = gear
}
