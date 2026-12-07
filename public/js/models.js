import * as T from '/engine/three.module.js'
import { ceilingLights, lampHeight } from './store-lighting.js'
import {
  items,
  departments,
  shelves,
  columns,
  bridges,
  wallRacks,
} from './world.js'
export const group = () => new T.Group()
const cached = new Map(),
  texCache = new Map(),
  baseGeo = {
    box: new T.BoxGeometry(1, 1, 1),
    ball: new T.SphereGeometry(1, 14, 10),
    tube: new T.CylinderGeometry(1, 1, 1, 8),
    disk: new T.CylinderGeometry(1, 1, 1, 32),
    cone: new T.ConeGeometry(1, 1, 12),
  }
const vertex = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.84,
})
function material(c) {
  if (typeof c !== 'string') return c
  if (!cached.has(c))
    cached.set(c, new T.MeshStandardMaterial({ color: c, roughness: 0.78 }))
  return cached.get(c)
}
export function mesh(g, geo, c, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const m = new T.Mesh(geo, Array.isArray(c) ? c : material(c))
  m.position.set(x, y, z)
  m.scale.set(sx, sy, sz)
  g.add(m)
  return m
}
export const box = (g, c, x, y, z, w, h, l) =>
  mesh(g, baseGeo.box, c, x, y, z, w, h, l)
const ball = (g, c, x, y, z, w, h, l) =>
  mesh(g, baseGeo.ball, c, x, y, z, w, h, l)
const cyl = (g, c, x, y, z, r, h, depth = r) =>
  mesh(g, baseGeo.disk, c, x, y, z, r, h, depth)
const cone = (g, c, x, y, z, r, h) => mesh(g, baseGeo.cone, c, x, y, z, r, h, r)
function rod(g, c, a, b, r) {
  let s = new T.Vector3(...a),
    e = new T.Vector3(...b),
    dir = e.clone().sub(s),
    m = mesh(
      g,
      baseGeo.tube,
      c,
      ...s.add(e).multiplyScalar(0.5).toArray(),
      r,
      dir.length(),
      r,
    )
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize())
  return m
}
export function texture(canvas) {
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
function canvasMat(key, w, h, draw) {
  if (texCache.has(key)) return texCache.get(key)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  let m = new T.MeshStandardMaterial({ map: texture(c), roughness: 0.8 })
  texCache.set(key, m)
  return m
}
function sign(
  label,
  bg = '#244f94',
  fg = '#fff2cd',
  sub = 'THE BIG BOX',
  symbol = '',
) {
  return canvasMat('sign' + label + bg + sub, 768, 176, (c, w, h) => {
    c.fillStyle = bg
    c.fillRect(0, 0, w, h)
    c.fillStyle = 'rgba(255,255,255,.14)'
    c.fillRect(0, 0, w, 5)
    c.fillStyle = '#ffcb45'
    c.fillRect(0, h - 10, w, 10)
    c.textBaseline = 'middle'
    let lx = 29
    if (symbol) {
      c.font = '76px sans-serif'
      c.fillText(symbol, 24, h * 0.47)
      lx = 135
    }
    c.fillStyle = fg
    c.font = '700 70px Cond, sans-serif'
    c.fillText(label, lx, h * 0.47, w - lx - 18)
    c.fillStyle = '#ebe6c5'
    c.font = '500 17px Mono, monospace'
    c.fillText(sub, lx, h * 0.83)
  })
}
function face(g, m, x, y, z, w, h, axis = 0) {
  const o = mesh(g, new T.PlaneGeometry(w, h), m, x, y, z)
  o.rotation.y = axis
  return o
}
const products = {}
const stockMaterials = new WeakMap()
export function packMat(k) {
  if (products[k]) return products[k]
  const m = new T.MeshStandardMaterial({
    map: new T.TextureLoader().load(
      '/art/' + (k === 'surprise' ? 'game' : k) + '.webp',
    ),
    roughness: 0.67,
  })
  m.map.colorSpace = T.SRGBColorSpace
  m.map.anisotropy = 4
  products[k] = m
  return m
}
function pack(g, k, x, y, z, w, h, depth, side = 0) {
  const sub = group()
  sub.position.set(x, y, z)
  sub.rotation.y = side
  g.add(sub)
  box(sub, items[k].color, 0, 0, 0, w, h, depth)
  face(sub, packMat(k), 0, 0, depth * 0.5 + 0.002, w, h)
  face(sub, packMat(k), 0, 0, -depth * 0.5 - 0.002, w, h, Math.PI)
  return sub
}
export function bake(root) {
  root.updateWorldMatrix(true, true)
  const inv = root.matrixWorld.clone().invert(),
    batches = new Map()
  const list = []
  root.traverse((o) => {
    if (o.isMesh && !Array.isArray(o.material)) list.push(o)
  })
  for (let o of list) {
    const original = o.material,
      plain =
        original.isMeshStandardMaterial &&
        !original.map &&
        !original.transparent &&
        !original.emissive?.getHex() &&
        !original.vertexColors,
      mat = plain ? vertex : original
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
    g.applyMatrix4(inv.clone().multiply(o.matrixWorld))
    const pos = g.attributes.position.array,
      norm = g.attributes.normal.array,
      uv = g.attributes.uv?.array
    let batch = batches.get(mat)
    if (!batch) {
      batch = { a: [], b: [], c: [], uv: [] }
      batches.set(mat, batch)
    }
    for (let v of pos) batch.a.push(v)
    for (let v of norm) batch.b.push(v)
    if (uv) for (let v of uv) batch.uv.push(v)
    if (plain) {
      const c = original.color
      for (let i = 0; i < pos.length; i += 3) batch.c.push(c.r, c.g, c.b)
    }
    g.dispose()
  }
  root.clear()
  for (const [mat, data] of batches) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(data.a, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(data.b, 3))
    if (data.c.length)
      geo.setAttribute('color', new T.Float32BufferAttribute(data.c, 3))
    if (data.uv.length)
      geo.setAttribute('uv', new T.Float32BufferAttribute(data.uv, 2))
    geo.computeBoundingSphere()
    const m = new T.Mesh(geo, mat)
    m.castShadow = true
    m.receiveShadow = true
    root.add(m)
  }
  return root
}
function rings(coords) {
  let pts = [],
    idx = [],
    uv = []
  const n = 18
  for (let i = 0; i < coords.length; i++) {
    let [y, w, d, zo = 0] = coords[i]
    for (let j = 0; j <= n; j++) {
      let a = (j / n) * Math.PI * 2
      pts.push(Math.cos(a) * w, y, Math.sin(a) * d + zo)
      uv.push(j / n, i / (coords.length - 1))
      if (i && j) {
        let k = i * (n + 1) + j
        idx.push(k - 1, k, k - n - 1, k - 1, k - n - 1, k - n - 2)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}
export function toyWeapon(k) {
  const g = group()
  if (k === 'blaster') {
    box(g, '#277cbd', 0, 0.025, -0.1, 0.123, 0.144, 0.33)
    for (const side of [-1, 1]) {
      ball(g, '#338ecb', side * 0.058, 0.026, -0.086, 0.025, 0.067, 0.157)
      box(g, '#f5ad40', side * 0.077, 0.027, -0.081, 0.009, 0.02, 0.094)
    }
    ball(g, '#225c9d', 0, -0.03, -0.2, 0.062, 0.055, 0.094)
    ball(g, '#326ea8', 0, 0.064, 0.073, 0.065, 0.056, 0.053)
    cyl(g, '#ef8c2e', 0, 0.04, -0.28, 0.08, 0.24).rotation.x = Math.PI / 2
    box(g, '#176288', 0, 0.11, -0.12, 0.1, 0.035, 0.15)
    box(g, '#ed942b', 0, -0.089, 0.008, 0.059, 0.14, 0.073).rotation.x = -0.14
    for (let z of [-0.34, -0.38])
      cyl(g, '#fbbe5f', 0, 0.04, z, 0.082, 0.025).rotation.x = Math.PI / 2
    cyl(g, '#ca662a', 0, 0.04, -0.405, 0.062, 0.012).rotation.x = Math.PI / 2
    cyl(g, '#6e4550', 0, 0.04, -0.414, 0.04, 0.008).rotation.x = Math.PI / 2
  } else if (k === 'bat') {
    rod(g, '#e98c3b', [0, 0, 0], [0, 0.7, -0.12], 0.052)
    rod(g, '#4f777b', [0, -0.1, 0.02], [0, 0.12, -0.02], 0.031)
  } else ball(g, '#d66b37', 0, 0, 0, 0.13, 0.13, 0.13)
  return bake(g)
}
export function floorGear(kind) {
  const pad = group()
  cyl(pad, '#553491', 0, 0.045, 0, 0.56, 0.09)
  cyl(pad, '#ffe44b', 0, 0.1, 0, 0.5, 0.035)
  cyl(pad, '#7545b5', 0, 0.13, 0, 0.4, 0.035)
  const base = bake(pad)
  const prize = toyWeapon(kind)
  prize.scale.setScalar(1.35)
  prize.rotation.z = -0.3
  base.add(prize)
  base.userData.prize = prize
  return base
}
let cartChrome
function tubularChrome() {
  if (cartChrome) return cartChrome
  const size = 128,
    cv = document.createElement('canvas')
  cv.width = cv.height = size
  const context = cv.getContext('2d'),
    pixels = context.createImageData(size, size)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const nx = (x / (size - 1)) * 2 - 1,
        ny = 1 - (y / (size - 1)) * 2,
        nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny))
      const sy = 2 * ny * nz,
        sx = 2 * nx * nz
      const fixture =
        Math.exp(-Math.pow((sy - 0.64) * 9, 2)) *
        Math.exp(-Math.pow((sx + 0.22) * 1.35, 2))
      const horizon = Math.exp(-Math.pow((sy - 0.04) * 8, 2))
      const light =
        104 + 26 * sy + 114 * fixture - 49 * horizon + 25 * Math.pow(1 - nz, 3)
      const i = (y * size + x) * 4
      pixels.data.set([light * 0.94, light * 0.99, light + 11, 255], i)
    }
  context.putImageData(pixels, 0, 0)
  cartChrome = new T.MeshMatcapMaterial({ matcap: texture(cv) })
  return cartChrome
}
export function cartModel() {
  const g = group(),
    metal = tubularChrome(),
    rubber = '#343642'
  for (const sx of [-1, 1]) {
    rod(g, metal, [sx * 0.263, 0.236, -0.445], [sx * 0.318, 0.236, 0.36], 0.025)
    rod(g, metal, [sx * 0.268, 0.239, -0.411], [sx * 0.34, 0.933, 0.403], 0.026)
    rod(g, metal, [sx * 0.318, 0.243, 0.35], [sx * 0.296, 0.485, -0.32], 0.021)
    rod(g, metal, [sx * 0.34, 0.931, 0.401], [sx * 0.341, 1.03, 0.555], 0.023)
    for (const sz of [-1, 1]) {
      const x = sx * (sz < 0 ? 0.255 : 0.307),
        z = sz * 0.366
      cyl(g, metal, x, 0.203, z, 0.052, 0.082)
      for (const s of [-1, 1])
        rod(
          g,
          metal,
          [x + s * 0.036, 0.212, z],
          [x + s * 0.036, 0.105, z + 0.028],
          0.016,
        )
      cyl(g, rubber, x, 0.1, z + 0.028, 0.09, 0.058).rotation.z = Math.PI / 2
      cyl(g, metal, x + sx * 0.031, 0.1, z + 0.028, 0.038, 0.009).rotation.z =
        Math.PI / 2
    }
  }
  for (let j = 0; j < 8; j++)
    rod(
      g,
      metal,
      [-0.25 + j * 0.072, 0.24, -0.4],
      [-0.25 + j * 0.072, 0.24, 0.346],
      0.008,
    )
  for (const z of [-0.41, 0.35])
    rod(g, metal, [-0.3, 0.24, z], [0.3, 0.24, z], 0.021)
  // The front is narrower and lower than the rear gate.
  const point = (side, along, height) => [
    side * (0.246 + 0.056 * along + 0.04 * height),
    0.474 + height * (0.355 + 0.094 * along),
    -0.43 + 0.75 * along + height * (-0.08 + 0.162 * along),
  ]
  for (const side of [-1, 1]) {
    for (let j = 0; j <= 13; j++)
      rod(g, metal, point(side, j / 13, 0), point(side, j / 13, 1), 0.0068)
    for (const h of [0, 0.23, 0.47, 0.72, 1])
      rod(
        g,
        metal,
        point(side, 0, h),
        point(side, 1, h),
        h === 1 ? 0.016 : h === 0 ? 0.013 : 0.0068,
      )
  }
  for (const along of [0, 1]) {
    for (let k = 0; k <= 10; k++) {
      const t = k / 5 - 1
      rod(g, metal, point(t, along, 0), point(t, along, 1), 0.0067)
    }
    for (const h of [0, 0.25, 0.5, 0.75, 1])
      rod(
        g,
        metal,
        point(-1, along, h),
        point(1, along, h),
        h === 1 ? 0.016 : 0.007,
      )
  }
  for (let j = 0; j < 9; j++)
    rod(g, metal, point(j / 4 - 1, 0, 0), point(j / 4 - 1, 1, 0), 0.0075)
  // Folded child seat and rubber corner buffers.
  box(g, '#823f41', 0, 0.716, 0.287, 0.47, 0.168, 0.035)
  rod(g, metal, [-0.265, 0.831, 0.278], [0.265, 0.831, 0.278], 0.013)
  for (const s of [-1, 1]) {
    ball(g, '#414857', s * 0.285, 0.831, -0.5, 0.033, 0.032, 0.045)
    cyl(g, '#303644', s * 0.37, 1.03, 0.555, 0.036, 0.034).rotation.z =
      Math.PI / 2
  }
  rod(g, '#b4342f', [-0.386, 1.03, 0.555], [0.386, 1.03, 0.555], 0.03)
  bake(g)
  g.userData.grips = [-1, 1].map((side) => {
    const grip = new T.Object3D()
    grip.position.set(side * 0.237, 1.046, 0.553)
    g.add(grip)
    return grip
  })
  return g
}
export function cartTag(name, color) {
  const g = group()
  const m = canvasMat('tag-' + name + color, 256, 72, (c) => {
    c.fillStyle = '#22323a'
    c.fillRect(0, 0, 256, 72)
    c.fillStyle = color
    c.fillRect(0, 0, 12, 72)
    c.fillStyle = '#fff4c6'
    c.font = '700 37px Cond, sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(name.toUpperCase(), 136, 35, 224)
  })
  face(g, m, 0, 0.754, 0.433, 0.55, 0.155)
  return g
}
export function cargo(g, stock) {
  g.clear()
  stock.slice(0, 8).forEach((k, i) => {
    pack(
      g,
      k,
      ((i % 2) - 0.5) * 0.29,
      0.688 + Math.floor(i / 4) * 0.292,
      ((Math.floor(i / 2) % 2) - 0.5) * 0.33,
      0.26,
      items[k].bulk > 1 ? 0.43 : 0.38,
      0.23,
      ((i * 0.83) % 1) - 0.4,
    )
  })
  return bake(g)
}
function rocket(g) {
  const r = group()
  r.position.set(0, 5.8, 0)
  r.rotation.z = -0.045
  g.add(r)
  const enamel = canvasMat('rocket-enamel', 640, 384, (c, w, h) => {
    const paint = c.createLinearGradient(0, 0, 0, h)
    paint.addColorStop(0, '#eae9dc')
    paint.addColorStop(0.6, '#e2e1d5')
    paint.addColorStop(1, '#acb0ad')
    c.fillStyle = paint
    c.fillRect(0, 0, w, h)
    for (const y of [79, 220, 284]) {
      c.fillStyle = '#b5b7b0'
      c.fillRect(0, y, w, 1)
      c.fillStyle = '#f0eee4'
      c.fillRect(0, y + 1, w, 1)
      for (let x = 8; x < w; x += 26) {
        c.fillStyle = '#afb3b1'
        c.beginPath()
        c.arc(x, y + 4, 1.15, 0, 2 * Math.PI)
        c.fill()
      }
    }
    for (const x of [10, 170, 330, 490]) {
      c.fillStyle = '#c4c5b9'
      c.fillRect(x, 0, 1, h)
      c.fillStyle = '#f5f1e5'
      c.fillRect(x + 1, 0, 1, h)
    }
  })
  mesh(r, new T.SphereGeometry(1, 36, 28), enamel, 0, 0, 0, 0.74, 1.85, 0.74)
  mesh(
    r,
    rings([
      [1.04, 0.59, 0.59],
      [1.36, 0.51, 0.51],
      [1.7, 0.34, 0.34],
      [1.9, 0.17, 0.17],
      [2.04, 0.015, 0.015],
    ]),
    '#c64137',
  )
  cyl(r, '#c64b3b', 0, -0.87, 0, 0.648, 0.14)
  cyl(r, '#637078', 0, -1.57, 0, 0.38, 0.4)
  cone(r, '#ffc751', 0, -1.91, 0, 0.27, 0.57).rotation.z = Math.PI
  for (let j = 0; j < 3; j++) {
    let a = j * 2.094
    // The swept vanes make the rocket's profile visible from every aisle.
    const swept = new T.Shape()
    swept.moveTo(0.52, -0.32)
    swept.bezierCurveTo(0.91, -0.67, 1.15, -1.43, 1.02, -2.04)
    swept.quadraticCurveTo(0.85, -1.88, 0.71, -1.45)
    swept.lineTo(0.37, -1.26)
    swept.closePath()
    const vane = new T.ExtrudeGeometry(swept, {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.055,
      bevelSegments: 3,
      steps: 1,
      curveSegments: 9,
    })
    vane.translate(0, 0, -0.055)
    mesh(r, vane, '#c34437').rotation.y = a + 0.45
  }
  for (let side of [-1, 1]) {
    ball(r, '#b99465', 0, 0.46, side * 0.705, 0.34, 0.35, 0.075)
    ball(r, '#2c7089', 0, 0.47, side * 0.763, 0.257, 0.263, 0.037)
    ball(r, '#95d1db', -0.07, 0.54, side * 0.794, 0.075, 0.095, 0.015)
  }
  rod(g, '#52565b', [0, 7.65, 0], [0, 10.4, 0], 0.014)
  const ring = mesh(
    g,
    new T.TorusGeometry(4.3, 0.067, 8, 64),
    '#809097',
    0,
    8.84,
    0,
  )
  ring.rotation.x = Math.PI / 2
  for (let j = 0; j < 12; j++) {
    const a = (j * Math.PI) / 6
    box(
      g,
      '#ffdc91',
      Math.sin(a) * 4.3,
      8.72,
      Math.cos(a) * 4.3,
      0.2,
      0.1,
      0.15,
    )
  }
}
function polishedFloor() {
  const map = new T.TextureLoader().load('/art/arena-floor.webp')
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const mat = new T.MeshBasicMaterial({ map, toneMapped: false })
  // Broad, rough reflections of the ceiling banks follow the viewing angle.
  // The diffuse floor map contains their irradiance and fixture occlusion.
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 aisleFloor;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\naisleFloor=(modelMatrix*vec4(transformed,1.)).xyz;',
      )
    shader.fragmentShader =
      'varying vec3 aisleFloor;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec3 ray=reflect(normalize(aisleFloor-cameraPosition),vec3(0.,1.,0.));
      vec2 ceiling=aisleFloor.xz+ray.xz*7.36/max(ray.y,.05);
      vec2 lightCell=abs(mod(ceiling,vec2(10.7,8.))-vec2(5.35,4.));
      float softSpot=exp(-dot(lightCell*vec2(.44,.85),lightCell*vec2(.44,.85)));
      float sheet=1.-smoothstep(6.,9.,length(ceiling));
      float inside=1.-smoothstep(28.,33.,max(abs(ceiling.x),abs(ceiling.y)));
      float core=exp(-dot(lightCell*vec2(.95,2.8),lightCell*vec2(.95,2.8)));
      diffuseColor.rgb+=vec3(.045,.052,.079)*((softSpot+.65*core)*(1.-sheet)+sheet*1.32)*inside*(.65+.35*(1.-ray.y));
    `,
      )
  }
  return mat
}
function warehouseRoof(g) {
  const deck = canvasMat('roof-deck', 512, 192, (c, w, h) => {
    c.fillStyle = '#384054'
    c.fillRect(0, 0, w, h)
    for (let x = 0; x < w; x += 24) {
      c.fillStyle = '#2e3547'
      c.fillRect(x, 0, 5, h)
      c.fillStyle = '#444b5e'
      c.fillRect(x + 5, 0, 3, h)
    }
    c.fillStyle = '#282f40'
    c.fillRect(0, h - 3, w, 3)
  })
  deck.map.wrapS = deck.map.wrapT = T.RepeatWrapping
  deck.map.repeat.set(15, 14)
  const ceiling = mesh(g, new T.PlaneGeometry(66, 66), deck, 0, 8.86, 0)
  ceiling.rotation.x = Math.PI / 2
  const glass = canvasMat('court-skylight', 768, 768, (c, w, h) => {
    const sky = c.createLinearGradient(0, 0, w, h)
    sky.addColorStop(0, '#809eb4')
    sky.addColorStop(0.58, '#aec2cc')
    sky.addColorStop(1, '#7c98b2')
    c.fillStyle = sky
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#586473'
    c.lineWidth = 5
    for (let i = 0; i <= 8; i++) {
      c.beginPath()
      c.moveTo((i * w) / 8, 0)
      c.lineTo((i * w) / 8, h)
      c.stroke()
    }
    for (let i = 0; i <= 6; i++) {
      c.beginPath()
      c.moveTo(0, (i * h) / 6)
      c.lineTo(w, (i * h) / 6)
      c.stroke()
    }
  })
  const window = mesh(
    g,
    new T.CircleGeometry(6.5, 64),
    new T.MeshBasicMaterial({ map: glass.map }),
    0,
    8.81,
    0,
  )
  window.rotation.x = Math.PI / 2
  for (const [y, r] of [
    [8.71, 6.53],
    [8.19, 6.19],
  ]) {
    const ring = mesh(
      g,
      new T.TorusGeometry(r, 0.105, 8, 64),
      '#434958',
      0,
      y,
      0,
    )
    ring.rotation.x = Math.PI / 2
  }
  for (let j = 0; j < 24; j++) {
    const a = (j * Math.PI) / 12
    rod(
      g,
      '#5b6370',
      [Math.cos(a) * 6.2, 8.2, Math.sin(a) * 6.2],
      [Math.cos(a) * 6.5, 8.72, Math.sin(a) * 6.5],
      0.063,
    )
  }
  for (let z = -30; z <= 30; z += 6) {
    const struts =
      Math.abs(z) < 6
        ? [
            [-32.6, -6.5],
            [6.5, 32.6],
          ]
        : [[-32.6, 32.6]]
    for (const [x0, x1] of struts) {
      box(g, '#465165', (x0 + x1) / 2, 8.55, z, x1 - x0, 0.1, 0.21)
      box(g, '#303a50', (x0 + x1) / 2, 7.84, z, x1 - x0, 0.12, 0.24)
      for (let x = x0; x < x1 - 0.9; x += 2.8) {
        rod(g, '#566072', [x, 7.9, z], [Math.min(x + 1.4, x1), 8.51, z], 0.05)
        rod(
          g,
          '#434d60',
          [Math.min(x + 1.4, x1), 8.51, z],
          [Math.min(x + 2.8, x1), 7.9, z],
          0.05,
        )
      }
    }
  }
  for (let x of [-27, -16, -7.4, 7.4, 16, 27])
    box(g, '#384257', x, 8.46, 0, 0.15, 0.38, 65.3)
  const emitter = new T.MeshBasicMaterial({ color: '#edf0ff' })
  const glowCanvas = document.createElement('canvas')
  glowCanvas.width = 128
  glowCanvas.height = 128
  const ctx = glowCanvas.getContext('2d'),
    gradient = ctx.createRadialGradient(64, 64, 1, 64, 64, 62)
  gradient.addColorStop(0, 'rgba(199,215,255,.28)')
  gradient.addColorStop(0.5, 'rgba(165,194,255,.11)')
  gradient.addColorStop(1, 'rgba(136,174,255,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  const halo = new T.MeshBasicMaterial({
    map: texture(glowCanvas),
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
  })
  for (const { x, z } of ceilingLights) {
    for (const offset of [-0.75, 0.75])
      rod(g, '#485169', [x + offset, 7.45, z], [x + offset, 8.74, z], 0.015)
    box(g, '#8992a0', x, lampHeight + 0.08, z, 2.14, 0.15, 0.43)
    for (const dz of [-0.09, 0.09])
      box(g, emitter, x, lampHeight, z + dz, 2.02, 0.04, 0.12)
    const flare = mesh(
      g,
      new T.PlaneGeometry(3.35, 1.12),
      halo,
      x,
      lampHeight - 0.04,
      z,
    )
    flare.rotation.x = Math.PI / 2
  }
  // Suspended return-air ducts in the perimeter aisles.
  for (const x of [-24, 24]) {
    rod(g, '#737d8a', [x, 7.94, -31], [x, 7.94, 31], 0.24)
    for (let z = -30; z < 32; z += 3.3)
      rod(g, '#576170', [x, 7.94, z], [x, 7.94, z + 0.075], 0.254)
  }
}
const emoji = ['🎮', '🧸', '🏎️', '🧱', '🚀', '🏀', '🏠', '🛒', '⭐']
export function arena() {
  const g = group(),
    floor = mesh(g, new T.PlaneGeometry(66, 66), polishedFloor(), 0, 0, 0)
  floor.rotation.x = -Math.PI / 2
  for (let side of [-1, 1]) {
    for (let axis = 0; axis < 2; axis++) {
      const wall = group()
      g.add(wall)
      wall.rotation.y = (axis * Math.PI) / 2
      box(wall, '#818998', 0, 4.9, side * 32.9, 66, 9.8, 0.5)
      box(wall, '#536d92', 0, 1, side * 32.6, 66, 2, 0.14)
      box(wall, '#b3974c', 0, 5.6, side * 32.6, 66, 0.34, 0.13)
      box(wall, '#344f7c', 0, 6.25, side * 32.6, 66, 0.98, 0.13)
      for (let x of [-22, 0, 22]) {
        box(wall, '#485763', x, 1.66, side * 32.47, 5.1, 3.32, 0.19)
        for (let i = 0; i < 16; i++)
          box(
            wall,
            i % 2 ? '#8d999d' : '#72828c',
            x,
            0.12 + i * 0.197,
            side * 32.32,
            4.82,
            0.177,
            0.08,
          )
        for (let sx of [-1, 1])
          cyl(wall, '#e6b234', x + sx * 2.85, 0.53, side * 31.9, 0.13, 1.06)
      }
    }
  }
  warehouseRoof(g)
  const postPaint = canvasMat('column-jacket', 128, 384, (c, w, h) => {
    const panel = c.createLinearGradient(0, 0, w, 0)
    panel.addColorStop(0, '#1e3f71')
    panel.addColorStop(0.08, '#305488')
    panel.addColorStop(0.9, '#2a4d82')
    panel.addColorStop(1, '#1c3967')
    c.fillStyle = panel
    c.fillRect(0, 0, w, h)
    for (const y of [4, h - 9])
      for (const x of [6, w - 8]) {
        c.fillStyle = '#212e42'
        c.fillRect(x, y, 3, 4)
        c.fillStyle = '#8491a1'
        c.fillRect(x, y, 2, 1)
      }
    for (let i = 0; i < 62; i++) {
      const x = (i * 47) % w,
        y = h - 3 - ((i * 71) % 82)
      c.fillStyle = i % 3 ? 'rgba(118,128,139,.25)' : 'rgba(26,38,57,.38)'
      c.fillRect(x, y, (i % 6) + 1, 1)
    }
  })
  for (let col of columns) {
    box(g, '#2d5089', col.x, 4.4, col.z, 0.83, 8.8, 0.83)
    for (const side of [-1, 1])
      box(g, '#304c79', col.x + side * 0.42, 5.32, col.z, 0.033, 5.5, 0.86)
    box(g, '#203e75', col.x, 1.25, col.z, 0.94, 2.5, 0.94)
    for (let j = 0; j < 4; j++) {
      const a = (j * Math.PI) / 2
      face(
        g,
        postPaint,
        col.x + Math.sin(a) * 0.471,
        1.26,
        col.z + Math.cos(a) * 0.471,
        0.94,
        2.49,
        a,
      )
    }
    box(g, '#aa8b50', col.x, 2.59, col.z, 0.94, 0.2, 0.94)
    box(g, '#495a62', col.x, 0.102, col.z, 1.03, 0.204, 1.03)
  }
  for (let x of [-3.7, 3.7]) {
    box(g, '#9c776d', x, 0.009, 0, 0.075, 0.015, 64)
    box(g, '#9c776d', 0, 0.009, x, 64, 0.015, 0.075)
  }
  cyl(g, '#815b5f', 0, 0.013, 0, 5.8, 0.024)
  cyl(g, '#d8b67d', 0, 0.029, 0, 5.62, 0.012)
  cyl(g, '#8b6669', 0, 0.04, 0, 5.5, 0.011)
  for (let d of departments) {
    if (d.id === 4) continue
    const z = d.z + (d.z < 0 ? 4.4 : -4.4),
      y = 4.8,
      x = d.x
    let m = sign(
      d.name,
      '#2c5794',
      '#fff3cb',
      'DEPARTMENT 0' + (d.id + 1),
      emoji[d.id],
    )
    let board = group()
    board.position.set(x, y, z)
    g.add(board)
    if (d.z === 0) board.rotation.y = Math.PI / 2
    box(board, '#254474', 0, 0, 0, 6.1, 1.42, 0.14)
    face(board, m, 0, 0, 0.074, 6.06, 1.37)
    face(board, m, 0, 0, -0.074, 6.06, 1.37, Math.PI)
    for (let s of [-1, 1])
      rod(board, '#64727b', [s * 2.15, 0.7, 0], [s * 2.15, 5.55, 0], 0.017)
  }
  const wallStock = new T.MeshStandardMaterial({
    map: new T.TextureLoader().load('/art/stock-wall.webp'),
    roughness: 0.87,
  })
  wallStock.map.colorSpace = T.SRGBColorSpace
  wallStock.map.anisotropy = 4
  for (const r of wallRacks) {
    let f = group()
    g.add(f)
    f.position.set(r.x, 0, r.z)
    f.rotation.y = r.yaw
    box(f, '#526577', 0, 1.415, 0, 7.1, 2.83, 1.05)
    face(f, wallStock, 0, 1.46, 0.531, 7.04, 2.68)
    box(f, '#b9a16c', 0, 2.87, 0, 7.18, 0.075, 1.08)
    box(f, '#344657', 0, 0.12, 0, 7.13, 0.24, 1.09)
  }
  const wallbrand = sign(
    'THE BIG BOX',
    '#32659a',
    '#ffdb60',
    'TOYS  •  GAMES  •  MORE',
    '★',
  )
  for (let side of [-1, 1])
    face(g, wallbrand, 0, 7.76, side * 32.52, 10, 2.2, side > 0 ? Math.PI : 0)
  const backing = canvasMat('shelf-perforations', 1024, 320, (c, w, h) => {
    c.fillStyle = '#596173'
    c.fillRect(0, 0, w, h)
    for (let level = 0; level < 4; level++) {
      const y = level * 80,
        shade = c.createLinearGradient(0, y, 0, y + 80)
      shade.addColorStop(0, '#323846')
      shade.addColorStop(0.36, '#464e61')
      shade.addColorStop(1, '#626a7a')
      c.fillStyle = shade
      c.fillRect(0, y, w, 80)
    }
    for (let y = 5; y < h; y += 9)
      for (let x = 4; x < w; x += 9) {
        c.fillStyle = 'rgba(164,174,185,.30)'
        c.fillRect(x, y + 1, 1.6, 1.5)
        c.fillStyle = 'rgba(16,24,35,.70)'
        c.fillRect(x, y, 1.6, 1.5)
      }
    for (let x = 0; x < w; x += 154) {
      c.fillStyle = '#434b5c'
      c.fillRect(x, 0, 4, h)
      c.fillStyle = '#626c7b'
      c.fillRect(x + 4, 0, 2, h)
    }
  })
  const endcap = canvasMat('shelf-end', 160, 288, (c, w, h) => {
    const paint = c.createLinearGradient(0, 0, w, 0)
    paint.addColorStop(0, '#404f62')
    paint.addColorStop(0.12, '#63748a')
    paint.addColorStop(0.9, '#57647a')
    paint.addColorStop(1, '#39495e')
    c.fillStyle = paint
    c.fillRect(0, 0, w, h)
    for (let y = 10; y < h; y += 10)
      for (const x of [9, w - 12]) {
        c.fillStyle = '#394456'
        c.fillRect(x, y, 2, 4)
      }
    c.fillStyle = '#37485b'
    c.fillRect(0, h - 21, w, 21)
    c.fillStyle = '#8995a0'
    c.fillRect(0, 1, w, 3)
  })
  const price = canvasMat('pricetag', 512, 40, (c) => {
    c.fillStyle = '#8b95a3'
    c.fillRect(0, 0, 512, 40)
    for (let i = 0; i < 5; i++) {
      let x = i * 104 + 9
      c.fillStyle = i % 3 ? '#dedccb' : '#e7c46e'
      c.fillRect(x, 4, 32, 31)
      c.fillStyle = '#494f56'
      c.fillRect(x + 3, 8, 22, 2)
      c.font = 'bold 12px sans-serif'
      c.fillText(['4.99', '9.99', '6.49', '12.99', '8.99'][i], x + 3, 22)
      for (let n = 0; n < 13; n++)
        c.fillRect(x + 3 + n * 1.4, 25, n % 3 ? 0.65 : 1.2, 6)
    }
  })
  for (let s of shelves) {
    const center = s.dept === 4,
      checkout = s.dept === 7
    if (center) {
      cyl(g, '#7f8693', 0, 0.45, 0, 2.48, 0.9)
      cyl(g, '#526784', 0, 0.48, 0, 2.51, 0.58)
      cyl(g, '#a6a8a8', 0, 0.81, 0, 2.52, 0.085)
      cyl(g, '#c0ad83', 0, 0.94, 0, 2.55, 0.145)
      const blocks = ['#b15343', '#d5ab49', '#537a99', '#6d8b74']
      for (let i = 0; i < 8; i++) {
        const upper = i >= 6,
          w = 0.77,
          h = upper ? 0.66 : 0.72,
          deep = 0.74
        const x = upper ? i - 6 - 0.61 : ((i % 3) - 1) * 0.795,
          z = upper ? 0 : (Math.floor(i / 3) - 0.5) * 0.795
        const y = 1.013 + (upper ? 0.72 : 0) + h / 2
        box(g, blocks[(i * 3) % 4], x, y, z, w, h, deep)
        box(g, '#ab9874', x, y + h / 2 + 0.002, z, 0.05, 0.004, deep * 0.985)
      }
      continue
    }
    if (checkout) {
      box(g, '#345d8c', s.x, 0.48, s.z, s.w, 0.96, s.l)
      box(g, '#b8c4c8', s.x, 1.02, s.z, s.w + 0.13, 0.13, s.l + 0.12)
      box(g, '#414d57', s.x, 1.104, s.z, 1.38, 0.04, 2.9)
      box(g, '#48505a', s.x, 1.36, s.z + 1.3, 0.33, 0.49, 0.26)
      box(g, '#25303c', s.x, 1.76, s.z + 1.24, 0.85, 0.58, 0.13)
      continue
    }
    box(g, '#586c81', s.x, 1.37, s.z, 0.12, 2.72, s.l)
    for (const side of [-1, 1])
      face(
        g,
        backing,
        s.x + side * 0.064,
        1.38,
        s.z,
        s.l,
        2.7,
        (side * Math.PI) / 2,
      )
    box(g, '#46586a', s.x, 0.13, s.z, s.w, 0.26, s.l)
    for (let zz of [-1, 1]) {
      box(g, '#405b72', s.x, 1.41, s.z + zz * s.l * 0.5, s.w, 2.81, 0.095)
      face(
        g,
        endcap,
        s.x,
        1.41,
        s.z + zz * (s.l * 0.5 + 0.05),
        s.w,
        2.8,
        zz < 0 ? Math.PI : 0,
      )
      box(g, '#8293a0', s.x, 2.78, s.z + zz * s.l * 0.5, s.w + 0.07, 0.09, 0.13)
    }
    for (let lvl = 0; lvl < 4; lvl++) {
      let y = 0.31 + lvl * 0.665
      box(g, '#bdc6c6', s.x, y, s.z, s.w, 0.075, s.l)
      for (let side of [-1, 1]) {
        box(
          g,
          '#7e91a0',
          s.x + (side * s.w) / 2,
          y - 0.035,
          s.z,
          0.075,
          0.14,
          s.l,
        )
        for (let j = 0; j < 3; j++)
          face(
            g,
            price,
            s.x + side * (s.w / 2 + 0.041),
            y - 0.023,
            s.z + (j - 1) * 2.91,
            2.82,
            0.08,
            (side * Math.PI) / 2,
          )
      }
    }
    box(g, '#718091', s.x, 2.77, s.z, s.w + 0.03, 0.082, s.l)
    const topItems = [
      'game',
      'plush',
      'track',
      'bricks',
      'game',
      'balls',
      'house',
      'game',
      'tent',
    ]
    for (let i = 0; i < 3; i++) {
      const h = 0.32 + 0.09 * ((s.id + i) % 3)
      pack(
        g,
        topItems[s.dept],
        s.x + 0.1 * (i % 2 ? 1 : -1),
        2.811 + h / 2,
        s.z + (i - 1) * 2.85,
        0.61,
        h,
        0.43,
        ((s.id % 2 ? 1 : -1) * Math.PI) / 2 + i * 0.08,
      )
    }
  }
  for (const b of bridges) {
    box(g, '#436681', b.x, b.h / 2, b.z, b.w, b.h, b.l)
    box(g, '#dbb957', b.x, b.h, b.z, b.w + 0.06, 0.08, b.l + 0.05)
    for (let j = 0; j < 3; j++) {
      let h = (3 - j) * 0.17
      box(
        g,
        '#8b9ba3',
        b.x,
        h / 2,
        b.z + b.l / 2 + (j + 0.5) * 0.3,
        b.w * 0.84,
        h,
        0.3,
      )
    }
  }
  // Product murals and register markers keep department identity visible above the shelves.
  for (const d of departments) {
    if (d.id === 4) continue
    const k = [
      'game',
      'plush',
      'track',
      'bricks',
      'game',
      'balls',
      'house',
      'game',
      'tent',
    ][d.id]
    let wall = group()
    g.add(wall)
    if (d.z !== 0) {
      wall.position.set(d.x, 0, Math.sign(d.z) * 32.25)
      wall.rotation.y = d.z > 0 ? Math.PI : 0
    } else {
      wall.position.set(Math.sign(d.x) * 32.25, 0, d.z)
      wall.rotation.y = d.x > 0 ? -Math.PI / 2 : Math.PI / 2
    }
    for (let x of [-6.5, 6.5]) {
      box(wall, '#304862', x, 3.75, 0, 3.7, 2.7, 0.1)
      face(wall, packMat(k), x, 3.75, 0.06, 3.61, 2.61)
    }
  }
  for (let i = 0; i < 2; i++) {
    let s = shelves.find((r) => r.dept === 7 && Math.sign(r.x) === (i ? 1 : -1))
    if (!s) continue
    rod(g, '#5d6873', [s.x, 1.1, s.z + 0.45], [s.x, 3.85, s.z + 0.45], 0.048)
    let m = sign(String(i + 1), '#244c89', '#fcf1cb', 'CHECKOUT')
    box(g, '#3d6085', s.x, 3.83, s.z + 0.45, 0.84, 0.68, 0.25)
    face(g, m, s.x, 3.83, s.z + 0.582, 0.82, 0.64)
    face(g, m, s.x, 3.83, s.z + 0.318, 0.82, 0.64, Math.PI)
  }
  const bear = group()
  g.add(bear)
  bear.position.set(2.7, 0.55, -22.2)
  box(g, '#a7774d', 2.7, 0.27, -22.2, 2.7, 0.54, 2.15)
  ball(bear, '#b28660', 0, 0.85, 0, 0.69, 0.86, 0.55)
  ball(bear, '#c69b70', 0, 1.86, 0, 0.61, 0.56, 0.5)
  for (let side of [-1, 1]) {
    ball(bear, '#b78a62', side * 0.46, 2.26, -0.005, 0.23, 0.25, 0.16)
    ball(bear, '#d7b391', side * 0.46, 2.26, 0.116, 0.14, 0.16, 0.069)
    ball(bear, '#5e473b', side * 0.19, 1.91, 0.442, 0.055, 0.064, 0.032)
    ball(bear, '#b58b68', side * 0.61, 1.1, 0.01, 0.28, 0.47, 0.27)
    ball(bear, '#bb916a', side * 0.46, 0.29, 0.28, 0.39, 0.31, 0.49)
  }
  ball(bear, '#debd98', 0, 1.71, 0.452, 0.285, 0.19, 0.137)
  ball(bear, '#5f4536', 0, 1.78, 0.577, 0.125, 0.07, 0.046)
  rocket(g)
  return bake(g)
}
export function shelfStock(s, state) {
  const g = group()
  g.position.set(s.x, 0, s.z)
  if (!state.n) return g
  const specialty = [
    ['game', 'blaster'],
    ['plush', 'game'],
    ['track', 'surprise'],
    ['bricks', 'house'],
    ['blaster', 'game'],
    ['bat', 'balls'],
    ['house', 'plush'],
    ['game', 'surprise'],
    ['tent', 'balls'],
  ][s.dept]
  if (s.dept === 4 || s.dept === 7) {
    if (s.dept === 4) {
      for (let j = 0; j < Math.min(10, state.n); j++) {
        const angle = (j * Math.PI) / 5
        pack(
          g,
          j === 0 ? state.k : specialty[j % 2],
          Math.sin(angle) * 1.93,
          1.248,
          Math.cos(angle) * 1.93,
          0.55,
          0.47,
          0.32,
          angle,
        )
      }
      return bake(g)
    }
    let max = Math.min(state.n, 6)
    for (let j = 0; j < max; j++)
      pack(
        g,
        j === 0 ? state.k : specialty[j % 2],
        ((j % 3) - 1) * 0.48,
        1.28,
        Math.floor(j / 3) * 0.51 - 0.8,
        0.47,
        0.4,
        0.29,
        j * 0.33,
      )
    return bake(g)
  }
  const ratio = state.n / s.stock.length
  for (let side of [-1, 1])
    for (let j = 0; j < Math.ceil(31 * ratio); j++) {
      let level = j % 4,
        slot = Math.floor(j / 4),
        k = slot % 5 === 0 ? state.k : specialty[(slot + level) % 2]
      let l = 0.55 + ((s.id + j * 7) % 6) * 0.078,
        h = 0.36 + ((j * 13) % 5) * 0.045
      pack(
        g,
        k,
        side * (0.44 + ((j * 3 + s.id) % 5) * 0.018),
        0.36 + level * 0.665 + h / 2,
        (slot - 3.5) * 1.11 + 0.055 * Math.sin(j * 2 + s.id),
        l,
        h,
        0.35 + 0.02 * (j % 4),
        (side * Math.PI) / 2 + 0.045 * Math.sin(j + s.id),
      )
    }
  bake(g)
  // Shelf lips and adjacent cartons shade the lower part of each package.
  for (const obj of g.children) {
    const geo = obj.geometry,
      pos = geo.attributes.position,
      colors = geo.attributes.color
    if (!colors) {
      if (!stockMaterials.has(obj.material)) {
        const shaded = obj.material.clone()
        shaded.vertexColors = true
        stockMaterials.set(obj.material, shaded)
      }
      obj.material = stockMaterials.get(obj.material)
    }
    const rgb =
      colors || new T.Float32BufferAttribute(new Float32Array(pos.count * 3), 3)
    for (let i = 0; i < pos.count; i++) {
      const shelfLevel = Math.min(3, Math.floor((pos.getY(i) - 0.35) / 0.665))
      const above = pos.getY(i) - 0.36 - shelfLevel * 0.665
      const amount = 0.67 + 0.32 * T.MathUtils.clamp(above / 0.48, 0, 1)
      rgb.setXYZ(
        i,
        amount * (colors ? rgb.getX(i) : 1),
        amount * (colors ? rgb.getY(i) : 1),
        amount * (colors ? rgb.getZ(i) : 1),
      )
    }
    geo.setAttribute('color', rgb)
  }
  return g
}
export function structure(kind, preview = false, ok = true) {
  const g = group()
  if (kind === 'bricks') {
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 6; i++) {
        let c = ['#bf5746', '#e4b342', '#417caa'][
          (j * 7 + i * 3 + Math.floor(i / 2)) % 3
        ]
        box(g, c, (i - 2.5) * 0.49, 0.17 + j * 0.31, 0, 0.48, 0.29, 0.69)
        if (j === 2) cyl(g, c, (i - 2.5) * 0.49, 1.0, 0, 0.14, 0.075)
      }
  } else if (kind === 'house') {
    box(g, '#c9828a', 0, 1.15, 0, 2.9, 2.3, 0.64)
    for (let x of [-0.85, 0.85])
      box(g, '#86aeb4', x, 1.36, -0.33, 0.61, 0.63, 0.05)
    let roof = box(g, '#964f50', 0, 2.39, 0, 3.05, 0.24, 0.94)
    roof.rotation.x = 0.09
  } else if (kind === 'track') {
    let m = box(g, '#b98650', 0, 0.45, 0, 2.75, 0.12, 3.1)
    m.rotation.x = -0.27
    for (let x of [-1.31, 1.31]) {
      m = box(g, '#dfb657', x, 0.54, 0, 0.13, 0.13, 3.1)
      m.rotation.x = -0.27
    }
  } else {
    box(g, '#448686', 0, 0.49, 0, 2.3, 0.98, 1.65)
    for (let x of [-1.07, 1.07])
      for (let z of [-0.76, 0.76])
        box(g, '#e6c8a2', x, 1.44, z, 0.064, 1.35, 0.064)
    for (let i = 0; i < 7; i++)
      box(
        g,
        i % 2 ? '#e4d8b7' : '#ba5a46',
        (i - 3) * 0.35,
        2.08,
        0,
        0.35,
        0.18,
        1.85,
      )
  }
  bake(g)
  if (preview)
    g.traverse((o) => {
      if (o.isMesh)
        o.material = new T.MeshBasicMaterial({
          color: ok ? '#92eabc' : '#f26551',
          transparent: true,
          opacity: 0.48,
          depthWrite: false,
        })
    })
  return g
}
export function rideOn() {
  const g = group()
  box(g, '#b74c3f', 0, 0.43, 0, 0.91, 0.36, 1.45)
  ball(g, '#df674e', 0, 0.54, -0.42, 0.47, 0.18, 0.41)
  box(g, '#2f474c', 0, 0.6, 0.19, 0.58, 0.15, 0.61)
  box(g, '#33505a', 0, 0.78, 0.43, 0.58, 0.43, 0.1)
  for (let x of [-0.46, 0.46])
    for (let z of [-0.46, 0.46])
      cyl(g, '#333e43', x, 0.24, z, 0.205, 0.13).rotation.z = Math.PI / 2
  rod(g, '#506069', [0, 0.53, -0.23], [0, 0.84, -0.19], 0.05)
  return bake(g)
}
export function looseModel(k) {
  const g = group()
  pack(g, k, 0, 0.24, 0, 0.48, 0.48, 0.32)
  return bake(g)
}
