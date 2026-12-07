import * as T from '/engine/three.module.js'
import {
  arena,
  shelfStock,
  cartModel,
  cargo,
  structure,
  looseModel,
  floorGear,
  rideOn,
  group,
  texture,
  cartTag,
} from './models.js'
import { outfitFor } from './outfits.js'
import { makeShopper, equipShopper, poseShopper } from './actor.js'
import { ShoulderCamera } from './camera.js'
import { shelves, departments } from './world.js'
const mixAngle = (a, b, k) =>
  a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k
function shadowMap() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const ctx = c.getContext('2d'),
    gr = ctx.createRadialGradient(32, 32, 0, 32, 32, 31)
  gr.addColorStop(0, 'rgba(33,40,47,.46)')
  gr.addColorStop(0.55, 'rgba(33,40,47,.27)')
  gr.addColorStop(1, 'rgba(33,40,47,0)')
  ctx.fillStyle = gr
  ctx.fillRect(0, 0, 64, 64)
  return new T.MeshBasicMaterial({
    map: texture(c),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  })
}
function groundShadow(mat, w, l) {
  const o = new T.Mesh(new T.PlaneGeometry(w, l), mat)
  o.rotation.x = -Math.PI / 2
  o.position.y = 0.05
  return o
}
function clearObject(g) {
  g?.traverse((o) => {
    if (o.isMesh && o.geometry && !o.geometry.userData.sharedActor)
      o.geometry.dispose()
    if (o.isSkinnedMesh) o.skeleton.dispose()
  })
  g?.removeFromParent()
}
export class ArenaView {
  constructor(container) {
    this.container = container
    this.gl = new T.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
    const ctx = this.gl.getContext(),
      dbg = ctx.getExtension('WEBGL_debug_renderer_info')
    this.soft =
      dbg &&
      /swiftshader|llvmpipe|software/i.test(
        ctx.getParameter(dbg.UNMASKED_RENDERER_WEBGL),
      )
    this.softwareMaterials = new WeakMap()
    this.qualityFrames = 0
    this.qualityTime = performance.now()
    container.parentElement.classList.toggle(
      'software-renderer',
      Boolean(this.soft),
    )
    this.gl.setPixelRatio(this.soft ? 0.88 : Math.min(devicePixelRatio, 1.45))
    this.gl.outputColorSpace = T.SRGBColorSpace
    this.gl.toneMapping = this.soft ? T.NoToneMapping : T.ACESFilmicToneMapping
    this.gl.toneMappingExposure = 1.02
    this.scene = new T.Scene()
    this.scene.background = new T.Color('#68738e')
    this.scene.fog = new T.Fog('#7c85a3', 13, 92)
    this.camera = new T.PerspectiveCamera(58, 1, 0.045, 115)
    this.gl.domElement.setAttribute('aria-label', 'The Big Box 3D game arena')
    container.replaceChildren(this.gl.domElement)
    this.scene.add(new T.HemisphereLight('#d6e3ff', '#9997b0', 1.26))
    const sun = new T.DirectionalLight('#f5ecdd', 1.48)
    sun.position.set(-17, 36, 12)
    this.scene.add(sun)
    const blue = new T.DirectionalLight('#a6c6ff', 0.84)
    blue.position.set(19, 15, -24)
    this.scene.add(blue)
    this.stage = arena()
    this.stage.traverse((o) => {
      o.castShadow = false
    })
    this.scene.add(this.stage)
    this.sun = sun
    this.scene.add(sun.target)
    if (!this.soft) {
      this.gl.shadowMap.enabled = true
      this.gl.shadowMap.type = T.PCFShadowMap
      sun.castShadow = true
      sun.shadow.mapSize.set(1024, 1024)
      Object.assign(sun.shadow.camera, {
        left: -12,
        right: 12,
        top: 12,
        bottom: -12,
        near: 0.2,
        far: 65,
      })
      sun.shadow.normalBias = 0.025
      sun.shadow.bias = -0.0003
      const floorShadows = new T.Mesh(
        new T.PlaneGeometry(66, 66),
        new T.ShadowMaterial({ opacity: 0.26, depthWrite: false }),
      )
      floorShadows.rotation.x = -Math.PI / 2
      floorShadows.position.y = 0.008
      floorShadows.receiveShadow = true
      this.scene.add(floorShadows)
    }
    this.shadows = shadowMap()
    this.storeStock = []
    this.people = new Map()
    this.carts = new Map()
    this.pieces = new Map()
    this.loose = new Map()
    this.cars = new Map()
    this.darts = new Map()
    this.closedMarkers = new Map()
    this.chase = new ShoulderCamera()
    this.first = true
    this.elapsed = 0
    this.snap = null
    this.preview = null
    for (let s of shelves) {
      let o = groundShadow(this.shadows, s.w + 1.65, s.l + 1.65)
      o.position.x = s.x
      o.position.z = s.z
      this.scene.add(o)
    }
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(container)
    this.resize()
  }
  resize() {
    let w = this.container.clientWidth,
      h = this.container.clientHeight
    if (!w || !h) return
    this.gl.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }
  sync(snap) {
    this.snap = snap
    snap.stock.forEach((a, i) => {
      const key = a.n
        ? Math.ceil(a.n / 4) + '-' + (a.n <= 3 ? a.k : '')
        : 'empty'
      if (this.storeStock[i]?.key === key) return
      clearObject(this.storeStock[i]?.obj)
      let obj = shelfStock(shelves[i], a)
      this.scene.add(obj)
      this.storeStock[i] = { key, obj }
    })
    for (let p of snap.players) {
      let obj = this.people.get(p.id)
      if (!obj && !p.alive && p.id !== snap.me.id) continue
      const outfit = outfitFor(p.outfit).id
      if (
        !obj ||
        obj.userData.coat !== p.coat ||
        obj.userData.outfit !== outfit
      ) {
        if (obj) clearObject(obj)
        obj = makeShopper(p.coat, p.id, outfit)
        obj.userData.coat = p.coat
        obj.position.set(p.x, 0, p.z)
        obj.rotation.y = -p.yaw
        obj.add(groundShadow(this.shadows, 1.3, 1.15))
        this.scene.add(obj)
        this.people.set(p.id, obj)
      }
      obj.visible = p.alive
      equipShopper(obj, p.gear)
    }
    for (let c of snap.carts) {
      let o = this.carts.get(c.id)
      if (!o) {
        o = cartModel()
        const basket = group()
        o.add(basket)
        o.userData.basket = basket
        o.position.set(c.x, 0, c.z)
        o.rotation.y = -c.yaw
        o.add(groundShadow(this.shadows, 1.5, 1.9))
        this.scene.add(o)
        this.carts.set(c.id, o)
      }
      let owner = snap.players[c.owner]
      if (
        o.userData.tagOwner !== c.owner ||
        o.userData.tagName !== owner?.name
      ) {
        clearObject(o.userData.tag)
        o.userData.tag = cartTag(
          owner?.name || 'Untagged',
          owner?.coat || '#a6a89d',
        )
        o.add(o.userData.tag)
        o.userData.tagOwner = c.owner
        o.userData.tagName = owner?.name
      }
      let key = c.items.join(',')
      if (key !== o.userData.key) {
        o.userData.key = key
        for (let m of [...o.userData.basket.children]) clearObject(m)
        cargo(o.userData.basket, c.items)
      }
    }
    this.syncFixed(
      this.pieces,
      snap.pieces,
      (b) => structure(b.kind),
      (b) => (-b.rot * Math.PI) / 2,
    )
    this.syncFixed(
      this.loose,
      snap.loose,
      (b) => (b.gear ? floorGear(b.kind) : looseModel(b.kind)),
      (b) => b.id * 0.56,
    )
    this.syncFixed(
      this.cars,
      snap.cars,
      () => rideOn(),
      (b) => -b.yaw,
    )
    const p = snap.me.preview
    if (p) {
      if (!this.preview || this.preview.userData.key !== p.kind + p.ok) {
        clearObject(this.preview)
        this.preview = structure(p.kind, true, p.ok)
        this.preview.userData.key = p.kind + p.ok
        this.scene.add(this.preview)
      }
      this.preview.position.set(p.x, 0.03, p.z)
      this.preview.rotation.y = (-p.rot * Math.PI) / 2
    } else if (this.preview) {
      clearObject(this.preview)
      this.preview = null
    }
    for (let b of snap.closed) {
      if (this.closedMarkers.has(b)) continue
      let d = departments[b],
        m = new T.Mesh(
          new T.PlaneGeometry(21.4, 21.4),
          new T.MeshBasicMaterial({
            color: '#c85238',
            opacity: 0.23,
            transparent: true,
            depthWrite: false,
          }),
        )
      m.rotation.x = -Math.PI / 2
      m.position.set(d.x, 0.065, d.z)
      this.closedMarkers.set(b, m)
      this.scene.add(m)
    }
    if (snap.mode === 'last' && snap.t > 537) {
      if (!this.safeRing) {
        this.safeRing = new T.Mesh(
          new T.RingGeometry(0.96, 1, 80),
          new T.MeshBasicMaterial({
            color: '#ffcd42',
            transparent: true,
            opacity: 0.85,
            side: T.DoubleSide,
          }),
        )
        this.safeRing.rotation.x = -Math.PI / 2
        this.safeRing.position.y = 0.11
        this.scene.add(this.safeRing)
      }
      this.safeRing.scale.setScalar(
        Math.max(0, 9 * (1 - Math.max(0, snap.t - 540) / 60)),
      )
    }
    if (!this.highlight) {
      this.highlight = new T.LineSegments(
        new T.EdgesGeometry(new T.BoxGeometry(1, 1, 1)),
        new T.LineBasicMaterial({ color: '#ffdb49' }),
      )
      this.scene.add(this.highlight)
    }
    const target = snap.me.target
    this.highlight.visible = target?.verb === 'grab' && !target.blocked
    if (this.highlight.visible) {
      const sh = shelves[target.id],
        p = snap.players[snap.me.id]
      if (sh.dept !== 4 && sh.dept !== 7) {
        const slot = Math.min(
          Math.ceil(((snap.stock[sh.id].n / sh.stock.length) * 31) / 4) - 1,
          Math.max(0, Math.round((p.z - sh.z) / 1.11 + 3.5)),
        )
        this.highlight.position.set(
          sh.x + (p.x < sh.x ? -0.46 : 0.46),
          1.24,
          sh.z + (slot - 3.5) * 1.11 + 0.02,
        )
        this.highlight.scale.set(0.45, 0.45, 0.79)
      } else this.highlight.visible = false
    }
    for (let e of snap.effects) {
      if (this.darts.has(e.id)) continue
      let o = new T.Mesh(
        new T.SphereGeometry(1, 8, 8),
        new T.MeshBasicMaterial({
          color: e.kind === 'balls' ? '#ed773a' : '#ffa236',
        }),
      )
      o.scale.setScalar(e.kind === 'balls' ? 0.15 : 0.065)
      this.scene.add(o)
      this.darts.set(e.id, { o, e, at: performance.now() })
    }
    if (this.soft) this.bakeLighting()
  }
  // A CPU-based WebGL driver can reuse vertex lighting for the static store
  // and each rigid body part, keeping the full scene and the same gameplay.
  bakeLighting() {
    this.scene.updateMatrixWorld(true)
    const normal = new T.Vector3()
    const location = new T.Vector3()
    const matrix = new T.Matrix3()
    const sun = new T.Vector3(-0.48, 0.78, 0.4).normalize()
    this.scene.traverse((o) => {
      const material = o.material
      if (!o.isMesh || !material?.isMeshStandardMaterial) return
      const geometry = o.geometry
      const normals = geometry.getAttribute('normal')
      const original = geometry.getAttribute('color')
      const colors = new Float32Array(normals.count * 3)
      matrix.getNormalMatrix(o.matrixWorld)
      for (let i = 0; i < normals.count; i++) {
        normal.fromBufferAttribute(normals, i).applyMatrix3(matrix).normalize()
        const direct = Math.max(0, normal.dot(sun))
        location
          .fromBufferAttribute(geometry.attributes.position, i)
          .applyMatrix4(o.matrixWorld)
        const court = Math.exp(-(location.x ** 2 + location.z ** 2) / 155)
        const ceiling = Math.min(1, Math.max(0, (location.y - 4) / 4))
        const overhead =
          0.84 +
          0.1 *
            Math.cos((location.x - 5.35) * 0.587) *
            Math.cos((location.z - 4) * 0.785) +
          0.22 * court
        const ambient =
          (0.39 + Math.max(-0.25, normal.y) * 0.17) *
          overhead *
          (1 - ceiling * 0.28)
        colors[i * 3] =
          (original ? original.getX(i) : material.color.r) *
          (ambient * 0.94 + 0.53 * direct * overhead)
        colors[i * 3 + 1] =
          (original ? original.getY(i) : material.color.g) *
          (ambient + 0.53 * direct * overhead)
        colors[i * 3 + 2] =
          (original ? original.getZ(i) : material.color.b) *
          (ambient * 1.23 + 0.61 * direct * overhead)
      }
      geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
      if (!this.softwareMaterials.has(material)) {
        this.softwareMaterials.set(
          material,
          new T.MeshBasicMaterial({
            map: material.map,
            vertexColors: true,
            side: material.side,
          }),
        )
      }
      o.material = this.softwareMaterials.get(material)
    })
  }
  syncFixed(map, arr, create, yaw) {
    let alive = new Set()
    for (const v of arr) {
      alive.add(v.id)
      let o = map.get(v.id)
      if (!o) {
        o = create(v)
        this.scene.add(o)
        map.set(v.id, o)
      }
      o.position.set(v.x, 0.03, v.z)
      o.rotation.y = yaw(v)
    }
    for (let [k, o] of map)
      if (!alive.has(k)) {
        clearObject(o)
        map.delete(k)
      }
  }
  render(dt, look, settings, follow) {
    const s = this.snap
    if (!s) return
    this.elapsed += dt
    const blend = 1 - Math.exp(-dt * 17),
      me = s.players[follow] || s.players[s.me.id]
    for (const o of this.loose.values()) {
      const prize = o.userData.prize
      if (prize) {
        prize.rotation.y = this.elapsed * 1.3
        prize.position.y =
          0.5 + Math.sin(this.elapsed * 3 + o.position.x) * 0.08
      }
    }
    const my = this.people.get(me.id)
    for (let p of s.players) {
      const o = this.people.get(p.id)
      if (!o) continue
      o.visible =
        p.alive && Math.hypot(p.x - me.x, p.z - me.z) < (this.soft ? 24 : 46)
      if (!o.visible) continue
      let height = p.height || 0
      if (p.car >= 0) height = 0.35
      o.position.lerp(new T.Vector3(p.x, height, p.z), blend)
      o.rotation.y = mixAngle(o.rotation.y, -p.yaw, blend)
    }
    for (let c of s.carts) {
      const o = this.carts.get(c.id)
      o.visible = Math.hypot(c.x - me.x, c.z - me.z) < (this.soft ? 23 : 42)
      if (!o.visible) continue
      o.position.y = c.driver >= 0 ? s.players[c.driver].height || 0 : 0
      o.position.x = T.MathUtils.lerp(o.position.x, c.x, blend)
      o.position.z = T.MathUtils.lerp(o.position.z, c.z, blend)
      o.rotation.y = mixAngle(o.rotation.y, -c.yaw, blend)
    }
    for (const p of s.players) {
      const actor = this.people.get(p.id)
      if (actor?.visible)
        poseShopper(
          actor,
          p,
          p.held >= 0 ? this.carts.get(p.held) : null,
          dt,
          s.t,
          p.id === s.me.id && look.aim,
        )
    }
    for (let [id, { o, e, at }] of this.darts) {
      let f = (performance.now() - at) / 220
      if (f > 1) {
        clearObject(o)
        this.darts.delete(id)
        continue
      }
      o.position.set(
        e.x + (e.tx - e.x) * f,
        1.26 + (e.kind === 'balls' ? Math.sin(f * Math.PI) * 0.45 : 0),
        e.z + (e.tz - e.z) * f,
      )
    }
    if (this.first) {
      this.chase.initial = true
      this.first = false
    }
    this.chase.frame(
      this.camera,
      my,
      {
        ...look,
        yaw: follow === s.me.id ? look.yaw : me.yaw,
        driving: me.held >= 0 || me.car >= 0,
        building: follow === s.me.id && !!s.me.preview,
      },
      settings,
      s.pieces,
      dt,
    )
    if (settings.shake && s.t - s.me.lastHit < 0.22) {
      this.camera.position.x += Math.sin(this.elapsed * 73) * 0.025
      this.camera.position.y += Math.cos(this.elapsed * 61) * 0.014
    }
    this.sun.position.set(me.x - 12, 25, me.z + 10)
    this.sun.target.position.set(me.x, 0, me.z)
    if (this.soft && ++this.qualityFrames === 15) {
      const ms = (performance.now() - this.qualityTime) / this.qualityFrames
      const ratio = this.gl.getPixelRatio()
      if (ms > 70 && ratio > 0.68)
        this.gl.setPixelRatio(Math.max(0.68, ratio - 0.08))
      this.qualityFrames = 0
      this.qualityTime = performance.now()
    }
    this.gl.render(this.scene, this.camera)
  }
  dispose() {
    this.ro.disconnect()
    this.scene.traverse((o) => {
      if (o.isMesh && !o.geometry.userData.sharedActor) o.geometry.dispose()
      if (o.isSkinnedMesh) o.skeleton.dispose()
    })
    this.gl.dispose()
    this.gl.forceContextLoss()
    this.container.replaceChildren()
  }
}
