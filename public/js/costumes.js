import * as T from '/engine/three.module.js'
import { outfits, outfitFor } from './outfits.js'

const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const positions = [],
  parents = [],
  names = []
function joint(name, parent, x, y, z) {
  names.push(name)
  parents.push(names.indexOf(parent))
  positions.push(v(x, y, z))
}
joint('Pelvis', '', 0, 0.72, 0.01)
joint('Spine', 'Pelvis', 0, 0.84, 0)
joint('Chest', 'Spine', 0, 1.045, 0)
joint('Neck', 'Chest', 0, 1.282, -0.006)
joint('Head', 'Neck', 0, 1.46, -0.006)
joint('Tail', 'Pelvis', 0, 0.765, 0.12)
joint('TailTip', 'Tail', 0, 0.714, 0.31)
joint('Topper', 'Head', 0, 1.718, 0.013)
for (const [s, sg] of [
  ['L', -1],
  ['R', 1],
]) {
  joint('Eye' + s, 'Head', sg * 0.079, 1.496, -0.22)
  joint('UpperArm' + s, 'Chest', sg * 0.19, 1.263, -0.005)
  joint('Forearm' + s, 'UpperArm' + s, sg * 0.266, 1.026, 0.001)
  joint('Hand' + s, 'Forearm' + s, sg * 0.335, 0.803, -0.022)
  joint('Knuckles' + s, 'Hand' + s, sg * 0.361, 0.73, -0.029)
  joint('Thigh' + s, 'Pelvis', sg * 0.108, 0.705, 0.004)
  joint('Shin' + s, 'Thigh' + s, sg * 0.134, 0.425, -0.017)
  joint('Foot' + s, 'Shin' + s, sg * 0.153, 0.115, 0.018)
}
const built = new Map()
const cloth = new T.MeshPhongMaterial({
  vertexColors: true,
  shininess: 21,
  specular: '#252525',
})
cloth.onBeforeCompile = (shader) => {
  shader.vertexShader =
    'attribute float craftSurface; varying float fabric; varying vec3 stitchPos;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n fabric=craftSurface; stitchPos=position;',
    )
  shader.fragmentShader =
    'varying float fabric; varying vec3 stitchPos;\n' +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
    #include <color_fragment>
    float weave=.5+.5*sin(stitchPos.y*660.+stitchPos.z*65.)*sin((stitchPos.x+stitchPos.z*.75)*590.);
    float visible=1.-smoothstep(.5,2.2,fwidth(stitchPos.y)*550.);
    diffuseColor.rgb*=1.+fabric*visible*(weave-.5)*.13;
  `,
    )
}
const skins = {
  dino: '#bf805b',
  duck: '#e3a482',
  robot: '#8e5b46',
  space: '#b67c60',
}
const hairColors = {
  dino: '#3a292d',
  duck: '#8a492f',
  robot: '#30262b',
  space: '#322b3b',
}
const shellColors = {
  dino: '#22b795',
  duck: '#f1ba37',
  robot: '#c99560',
  space: '#d5cceb',
}
const accentColors = {
  dino: '#ff913d',
  duck: '#ed782d',
  robot: '#e96951',
  space: '#8770cb',
}
const cream = '#fff1ce',
  navy = '#354665',
  ink = '#302c3c'
const rotation = (x = 0, y = 0, z = 0) => new T.Euler(x, y, z)
const orient = (x, y, z) => new T.Quaternion().setFromEuler(rotation(x, y, z))

// Each sculpted piece is painted and weighted to its joint at export into a
// single indexed mesh. A lobby of sixteen shoppers needs one draw per body.
class Pattern {
  constructor() {
    this.p = []
    this.n = []
    this.c = []
    this.j = []
    this.w = []
    this.i = []
    this.f = []
  }
  put(
    bone,
    color,
    geo,
    at = [0, 0, 0],
    scale = [1, 1, 1],
    q = new T.Quaternion(),
    fabric = 1,
  ) {
    const start = this.p.length / 3,
      j = names.indexOf(bone),
      col = new T.Color(color)
    const matrix = new T.Matrix4().compose(v(...at), q, v(...scale))
    geo.applyMatrix4(matrix)
    const attrs = geo.attributes,
      idx = geo.index
    for (let k = 0; k < attrs.position.count; k++) {
      this.p.push(
        attrs.position.getX(k),
        attrs.position.getY(k),
        attrs.position.getZ(k),
      )
      this.n.push(
        attrs.normal.getX(k),
        attrs.normal.getY(k),
        attrs.normal.getZ(k),
      )
      this.c.push(col.r, col.g, col.b)
      this.j.push(j, 0, 0, 0)
      this.w.push(1, 0, 0, 0)
      this.f.push(fabric)
    }
    if (idx) {
      for (let k = 0; k < idx.count; k++) this.i.push(start + idx.getX(k))
    } else for (let k = 0; k < attrs.position.count; k++) this.i.push(start + k)
    geo.dispose()
  }
  oval(b, c, x, y, z, rx, ry, rz, q, detail = 14, f = 1) {
    this.put(
      b,
      c,
      new T.SphereGeometry(1, detail, Math.max(6, Math.round(detail * 0.65))),
      [x, y, z],
      [rx, ry, rz],
      q,
      f,
    )
  }
  box(b, c, x, y, z, w, h, d, r = 0.018, q) {
    const geo = new T.BoxGeometry(w, h, d, 8, 8, 8),
      p = geo.attributes.position,
      n = geo.attributes.normal
    r = Math.min(r, w * 0.47, h * 0.47, d * 0.47)
    const bound = v(w / 2 - r, h / 2 - r, d / 2 - r),
      point = v(),
      core = v(),
      dir = v()
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i)
      core.copy(point).clamp(bound.clone().negate(), bound)
      dir.subVectors(point, core).normalize()
      point.copy(core).addScaledVector(dir, r)
      p.setXYZ(i, point.x, point.y, point.z)
      n.setXYZ(i, dir.x, dir.y, dir.z)
    }
    this.put(b, c, geo, [x, y, z], [1, 1, 1], q)
  }
  tube(b, c, pts, r, steps = 10) {
    const line = new T.CatmullRomCurve3(pts.map((p) => v(...p)))
    this.put(b, c, new T.TubeGeometry(line, steps, r, 6, false))
  }
  limb(b, c, a, e, rx, rz = rx) {
    const p = v(...a),
      end = v(...e),
      dir = end.clone().sub(p),
      length = dir.length()
    this.oval(
      b,
      c,
      ...p.add(end).multiplyScalar(0.5).toArray(),
      rx,
      length * 0.53,
      rz,
      new T.Quaternion().setFromUnitVectors(v(0, 1, 0), dir.normalize()),
    )
  }
  profile(b, c, rings, count = 28) {
    const coords = [],
      indices = []
    for (let row = 0; row < rings.length; row++) {
      const [y, rx, rz, z = 0, x = 0] = rings[row]
      for (let j = 0; j <= count; j++) {
        const a = (2 * Math.PI * j) / count
        coords.push(x + Math.cos(a) * rx, y, z + Math.sin(a) * rz)
        if (row && j) {
          const k = row * (count + 1) + j
          indices.push(
            k - count - 2,
            k - 1,
            k - count - 1,
            k - 1,
            k,
            k - count - 1,
          )
        }
      }
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    // The seam is smooth on the back and front of the costume.
    const n = geometry.attributes.normal
    for (let i = 0; i < rings.length; i++) {
      const j = i * (count + 1),
        norm = v()
          .fromBufferAttribute(n, j)
          .add(v().fromBufferAttribute(n, j + count))
          .normalize()
      n.setXYZ(j, norm.x, norm.y, norm.z)
      n.setXYZ(j + count, norm.x, norm.y, norm.z)
    }
    this.put(b, c, geometry)
  }
  sleeve(upper, lower, color, rings, pivot) {
    const start = this.p.length / 3
    this.profile(upper, color, rings, 19)
    for (let i = start; i < this.p.length / 3; i++) {
      const t = T.MathUtils.smoothstep(pivot - this.p[3 * i + 1], -0.042, 0.042)
      this.j[4 * i + 1] = names.indexOf(lower)
      this.w[4 * i] = 1 - t
      this.w[4 * i + 1] = t
    }
  }
  ring(b, c, x, y, z, rx, ry, r, q) {
    const geo = new T.TorusGeometry(1, r / rx, 7, 36)
    this.put(b, c, geo, [x, y, z], [rx, ry, rx], q)
  }
  // Rounded triangular felt fins, thicker at their stitched base.
  fin(b, c, a, e, t, width) {
    const A = v(...a),
      E = v(...e),
      tip = v(...t),
      mid = A.clone().lerp(E, 0.5).lerp(tip, 0.29)
    const p = [
      ...A.toArray(),
      ...E.toArray(),
      ...tip.toArray(),
      ...mid
        .clone()
        .add(v(width, 0, 0))
        .toArray(),
      ...mid
        .clone()
        .add(v(-width, 0, 0))
        .toArray(),
    ]
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    g.setIndex([0, 3, 1, 1, 3, 2, 2, 3, 0, 0, 1, 4, 1, 2, 4, 2, 0, 4])
    g.computeVertexNormals()
    this.put(b, c, g)
  }
  star(b, c, x, y, z, r) {
    const shape = new T.Shape()
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 + Math.PI / 2,
        d = i % 2 ? r * 0.46 : r
      shape[i ? 'lineTo' : 'moveTo'](d * Math.cos(a), d * Math.sin(a))
    }
    shape.closePath()
    this.put(
      b,
      c,
      new T.ExtrudeGeometry(shape, { depth: 0.003, bevelEnabled: false }),
      [x, y, z],
    )
  }
  finish(outfit) {
    // Knit and nylon hems follow the pelvis as the upper body leans into a
    // cart. The robot's corrugated chest stays rigid like a real carton.
    if (outfit !== 'robot') {
      const chest = names.indexOf('Chest'),
        spine = names.indexOf('Spine'),
        hips = names.indexOf('Pelvis')
      for (let i = 0; i < this.p.length / 3; i++) {
        const k = i * 4,
          y = this.p[i * 3 + 1]
        if (this.j[k] !== chest || y >= 1.1) continue
        const upper = T.MathUtils.smoothstep(y, 0.94, 1.1),
          lower = 1 - T.MathUtils.smoothstep(y, 0.765, 0.92)
        this.j[k + 1] = spine
        this.j[k + 2] = hips
        this.w[k] = upper
        this.w[k + 1] = 1 - upper - lower
        this.w[k + 2] = lower
      }
    }
    const g = new T.BufferGeometry()
    for (const [attr, data, count] of [
      ['position', this.p, 3],
      ['normal', this.n, 3],
      ['color', this.c, 3],
      ['skinWeight', this.w, 4],
      ['craftSurface', this.f, 1],
    ])
      g.setAttribute(attr, new T.Float32BufferAttribute(data, count))
    g.setAttribute('skinIndex', new T.Uint16BufferAttribute(this.j, 4))
    g.setIndex(this.i)
    g.computeBoundingSphere()
    g.userData.sharedActor = true
    return g
  }
}
function face(g, id) {
  const skin = skins[id],
    hair = hairColors[id],
    b = 'Head'
  g.oval('Neck', skin, 0, 1.276, -0.015, 0.085, 0.092, 0.075)
  g.oval(b, skin, 0, 1.467, -0.095, 0.192, 0.207, 0.152, undefined, 28)
  for (const [side, sg] of [
    ['L', -1],
    ['R', 1],
  ]) {
    const x = sg * 0.079,
      eye = 'Eye' + side,
      angle = orient(0, -sg * 0.23, 0)
    g.oval(b, skin, sg * 0.181, 1.454, -0.091, 0.036, 0.046, 0.03)
    g.oval(eye, '#fff8e5', x, 1.493, -0.228, 0.044, 0.047, 0.018, angle, 16, 0)
    g.oval(
      eye,
      hair,
      x - sg * 0.003,
      1.494,
      -0.245,
      0.027,
      0.033,
      0.01,
      angle,
      16,
      0,
    )
    g.oval(
      eye,
      '#211f2a',
      x - sg * 0.003,
      1.495,
      -0.252,
      0.016,
      0.023,
      0.005,
      angle,
      12,
      0,
    )
    g.oval(
      eye,
      '#fff9e7',
      x - 0.007,
      1.504,
      -0.257,
      0.0065,
      0.007,
      0.003,
      angle,
      9,
      0,
    )
    g.tube(
      b,
      hair,
      [
        [x - 0.035, 1.546 - sg * 0.005, -0.208],
        [x, 1.555, -0.22],
        [x + 0.03, 1.548 + sg * 0.005, -0.205],
      ],
      0.009,
      7,
    )
    g.oval(
      b,
      id === 'robot' ? '#b86e59' : '#d98d75',
      sg * 0.115,
      1.45,
      -0.215,
      0.03,
      0.014,
      0.005,
      angle,
      14,
    )
    for (let j = 0; j < 3; j++)
      g.oval(
        b,
        hair,
        sg * (0.106 + j * 0.009),
        1.454 - (j % 2) * 0.006,
        -0.223 + j * 0.004,
        0.0027,
        0.0027,
        0.003,
        angle,
        7,
      )
  }
  g.oval(b, skin, 0, 1.46, -0.244, 0.031, 0.028, 0.033, undefined, 18)
  // Place the whole smile on the cheek surface so its middle stays visible
  // when the face is seen in profile or under the shadow of a hood.
  const mouth = (color, spread, top, bottom, offset) => {
    const pts = [],
      idx = []
    for (let i = 0; i <= 18; i++) {
      const u = (i / 9 - 1) * spread,
        x = u * 0.064
      const yTop = 1.414 + 0.01 * u * u,
        gap = 0.036 * Math.max(0, 1 - u * u) ** 0.72
      for (const f of [top, bottom]) {
        const y = yTop - gap * f,
          z =
            -0.095 -
            0.152 *
              Math.sqrt(
                Math.max(
                  0.02,
                  1 - (x / 0.192) ** 2 - ((y - 1.467) / 0.207) ** 2,
                ),
              ) -
            offset
        pts.push(x, y, z)
      }
      if (i) {
        const j = i * 2
        idx.push(j - 2, j, j - 1, j - 1, j, j + 1)
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    g.put(b, color, geo)
  }
  mouth('#713b45', 1, 0, 1, 0.003)
  mouth('#fff1d9', 0.89, 0.03, 0.26, 0.0042)
  mouth('#ce7e80', 0.54, 0.73, 0.93, 0.0045)
  // A row of asymmetric soft curls peeks out from every hood.
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.046,
      y = 1.61 + 0.016 * Math.cos(i + 0.4)
    g.oval(
      b,
      hair,
      x,
      y,
      -0.18 + 0.2 * x * x,
      0.04 + 0.012 * (i % 2),
      0.038 + 0.01 * ((i + 1) % 3),
      0.036,
      orient(0, 0, (i - 2) * 0.2),
      12,
    )
  }
}
function hood(g, id) {
  const b = 'Head',
    cx = 0,
    cy = 1.504,
    cz = -0.014,
    rx = 0.248,
    ry = 0.253,
    rz = 0.215,
    edge = 0.932
  // Spherical cap built around the open face, looking towards negative Z.
  const shell = new T.SphereGeometry(
    1,
    40,
    22,
    0,
    2 * Math.PI,
    edge,
    Math.PI - edge,
  )
  shell.rotateX(-Math.PI / 2)
  g.put(b, shellColors[id], shell, [cx, cy, cz], [rx, ry, rz])
  g.ring(
    b,
    id === 'space' ? '#5e5386' : id === 'duck' ? '#e8a62b' : '#178c7c',
    0,
    cy,
    cz - rz * Math.cos(edge),
    rx * Math.sin(edge),
    ry * Math.sin(edge),
    0.013,
  )
}
function body(g, id) {
  const shell = shellColors[id],
    accent = accentColors[id],
    skin = skins[id]
  const shirt = id === 'robot' ? '#5a9b9c' : shell,
    pants =
      id === 'dino'
        ? '#405c78'
        : id === 'duck'
          ? '#457a96'
          : id === 'space'
            ? '#a19abb'
            : '#547489'
  g.profile('Chest', shirt, [
    [0.725, 0.13, 0.105],
    [0.745, 0.19, 0.129],
    [0.782, 0.208, 0.138],
    [0.88, 0.197, 0.139],
    [1.07, 0.199, 0.142],
    [1.187, 0.211, 0.134],
    [1.245, 0.198, 0.12],
    [1.29, 0.121, 0.09],
    [1.307, 0.085, 0.075],
  ])
  g.profile(
    'Chest',
    id === 'duck' ? '#dd982c' : id === 'dino' ? '#178b7c' : pants,
    [
      [0.731, 0.173, 0.12],
      [0.744, 0.194, 0.132],
      [0.768, 0.201, 0.133],
    ],
  )
  g.oval('Pelvis', pants, 0, 0.704, 0.012, 0.176, 0.123, 0.114)
  for (const [side, sg] of [
    ['L', -1],
    ['R', 1],
  ]) {
    const upper = 'UpperArm' + side,
      lower = 'Forearm' + side,
      hand = 'Hand' + side,
      knuckles = 'Knuckles' + side,
      thigh = 'Thigh' + side,
      shin = 'Shin' + side,
      foot = 'Foot' + side
    g.sleeve(
      upper,
      lower,
      shirt,
      [
        [0.802, 0.045, 0.046, -0.021, sg * 0.336],
        [0.821, 0.053, 0.053, -0.019, sg * 0.33],
        [0.861, 0.055, 0.056, -0.014, sg * 0.317],
        [0.88, 0.061, 0.06, -0.012, sg * 0.31],
        [0.902, 0.058, 0.061, -0.01, sg * 0.306],
        [0.94, 0.063, 0.065, -0.005, sg * 0.293],
        [1.01, 0.064, 0.064, 0, sg * 0.271],
        [1.045, 0.067, 0.067, 0.001, sg * 0.263],
        [1.141, 0.07, 0.071, 0, sg * 0.228],
        [1.222, 0.077, 0.077, -0.002, sg * 0.198],
        [1.267, 0.074, 0.075, -0.003, sg * 0.187],
        [1.29, 0.059, 0.063, -0.004, sg * 0.184],
        [1.306, 0.024, 0.03, -0.005, sg * 0.181],
      ],
      1.026,
    )
    const cuff = id === 'duck' ? navy : id === 'robot' ? '#e3bb69' : accent
    g.profile(
      lower,
      cuff,
      [
        [0.8, 0.049, 0.048, -0.022, sg * 0.337],
        [0.806, 0.055, 0.054, -0.021, sg * 0.335],
        [0.842, 0.056, 0.056, -0.017, sg * 0.324],
        [0.849, 0.052, 0.052, -0.016, sg * 0.322],
      ],
      18,
    )
    g.profile(
      lower,
      cream,
      [
        [0.825, 0.0565, 0.056, -0.019, sg * 0.329],
        [0.831, 0.0565, 0.056, -0.018, sg * 0.327],
      ],
      18,
    )
    g.oval(
      hand,
      id === 'space' ? '#f1dfd2' : skin,
      sg * 0.35,
      0.768,
      -0.025,
      0.047,
      0.065,
      0.047,
      orient(0, 0, -sg * 0.26),
    )
    g.oval(
      knuckles,
      id === 'space' ? '#f1dfd2' : skin,
      sg * 0.365,
      0.719,
      -0.036,
      0.039,
      0.045,
      0.031,
      orient(0, 0, -sg * 0.25),
    )
    g.oval(
      hand,
      id === 'space' ? cream : skin,
      sg * 0.324,
      0.746,
      -0.06,
      0.022,
      0.032,
      0.019,
      orient(-0.45, 0, sg * 0.3),
      12,
    )
    const shorts = id === 'dino' || id === 'robot'
    g.sleeve(
      thigh,
      shin,
      shorts ? skin : pants,
      [
        [0.123, 0.041, 0.042, 0.018, sg * 0.153],
        [0.158, 0.05, 0.046, 0.01, sg * 0.151],
        [0.265, 0.058, 0.06, 0.001, sg * 0.145],
        [0.324, 0.062, 0.06, 0, sg * 0.14],
        [0.398, 0.059, 0.067, -0.017, sg * 0.135],
        [0.437, 0.065, 0.07, -0.016, sg * 0.132],
        [0.516, 0.072, 0.075, -0.01, sg * 0.124],
        [0.62, 0.081, 0.083, 0, sg * 0.115],
        [0.718, 0.075, 0.079, 0.003, sg * 0.108],
      ],
      0.425,
    )
    g.profile(
      thigh,
      pants,
      [
        [0.459, 0.075, 0.08, -0.012, sg * 0.13],
        [0.466, 0.082, 0.085, -0.012, sg * 0.13],
        [0.487, 0.084, 0.088, -0.011, sg * 0.128],
        [0.543, 0.08, 0.086, -0.006, sg * 0.123],
        [0.625, 0.089, 0.093, 0.001, sg * 0.116],
        [0.704, 0.09, 0.093, 0.003, sg * 0.109],
        [0.736, 0.071, 0.078, 0.003, sg * 0.106],
      ],
      20,
    )
    if (shorts) {
      g.profile(
        thigh,
        '#607b8f',
        [
          [0.459, 0.077, 0.081, -0.012, sg * 0.13],
          [0.468, 0.083, 0.087, -0.012, sg * 0.13],
          [0.484, 0.085, 0.089, -0.011, sg * 0.128],
        ],
        20,
      )
      g.profile(
        shin,
        cream,
        [
          [0.132, 0.053, 0.052, 0.012, sg * 0.152],
          [0.196, 0.058, 0.056, 0.007, sg * 0.15],
          [0.27, 0.063, 0.064, 0, sg * 0.145],
          [0.287, 0.064, 0.065, 0, sg * 0.145],
          [0.294, 0.06, 0.062, 0, sg * 0.145],
        ],
        17,
      )
      for (let j = 0; j < 2; j++)
        g.profile(
          shin,
          id === 'dino' ? '#51ac9f' : accent,
          [
            [0.269 - j * 0.027, 0.064, 0.065, 0.001, sg * 0.145],
            [0.28 - j * 0.027, 0.0645, 0.065, 0.001, sg * 0.145],
          ],
          17,
        )
    }
    const shoe =
      id === 'duck'
        ? '#ed832a'
        : id === 'space'
          ? '#8b76c3'
          : id === 'robot'
            ? '#d96249'
            : '#e7743e'
    if (id === 'duck')
      g.limb(
        shin,
        shoe,
        [sg * 0.145, 0.329, -0.001],
        [sg * 0.154, 0.104, 0.017],
        0.067,
        0.069,
      )
    g.oval(foot, shoe, sg * 0.153, 0.118, -0.006, 0.078, 0.083, 0.106)
    g.oval(foot, shoe, sg * 0.153, 0.075, -0.058, 0.086, 0.069, 0.151)
    g.box(
      foot,
      id === 'duck' ? '#76523c' : cream,
      sg * 0.153,
      0.027,
      -0.055,
      0.179,
      0.047,
      0.303,
      0.023,
    )
    if (id !== 'duck') {
      g.oval(foot, cream, sg * 0.153, 0.065, -0.155, 0.082, 0.043, 0.06)
      for (let j = 0; j < 3; j++)
        g.tube(
          foot,
          cream,
          [
            [sg * 0.153 - 0.034, 0.146 - j * 0.009, -0.054 - j * 0.022],
            [sg * 0.153, 0.151 - j * 0.009, -0.058 - j * 0.022],
            [sg * 0.153 + 0.034, 0.146 - j * 0.009, -0.062 - j * 0.022],
          ],
          0.0045,
          4,
        )
    }
  }
}
function hoodSeam(g, color) {
  // Back and side panels of the oversized hood meet below the ear.
  for (const sg of [-1, 1]) {
    const points = [
      [sg * 0.042, 1.75, 0.014],
      [sg * 0.112, 1.7, 0.108],
      [sg * 0.159, 1.61, 0.144],
      [sg * 0.165, 1.51, 0.151],
      [sg * 0.153, 1.43, 0.145],
      [sg * 0.123, 1.36, 0.125],
    ]
    g.tube('Head', color, points, 0.0038, 16)
  }
}
function dino(g) {
  const b = 'Head',
    teal = shellColors.dino,
    orange = accentColors.dino
  hood(g, 'dino')
  hoodSeam(g, '#54cdab')
  g.oval(b, '#42c5a0', 0, 1.655, -0.16, 0.198, 0.071, 0.12, undefined, 24)
  for (const sg of [-1, 1]) {
    g.oval(b, '#41c6a0', sg * 0.111, 1.692, -0.077, 0.063, 0.063, 0.057)
    g.oval(b, '#fff0c8', sg * 0.111, 1.704, -0.12, 0.035, 0.039, 0.023)
    g.oval(b, ink, sg * 0.112, 1.708, -0.14, 0.016, 0.023, 0.008)
    g.oval(b, '#13796e', sg * 0.075, 1.689, -0.25, 0.014, 0.007, 0.007)
    g.oval(b, cream, sg * 0.148, 1.615, -0.207, 0.014, 0.024, 0.014)
  }
  for (const [a, e, t] of [
    [
      [0, 1.73, -0.03],
      [0, 1.73, 0.061],
      [0, 1.828, 0.035],
    ],
    [
      [0, 1.714, 0.057],
      [0, 1.673, 0.14],
      [0, 1.77, 0.145],
    ],
    [
      [0, 1.669, 0.134],
      [0, 1.593, 0.187],
      [0, 1.678, 0.235],
    ],
    [
      [0, 1.583, 0.184],
      [0, 1.505, 0.198],
      [0, 1.548, 0.255],
    ],
  ])
    g.fin(b, orange, a, e, t, 0.044)
  g.oval('Chest', '#8edcaa', 0, 1.025, -0.119, 0.145, 0.208, 0.032)
  g.tube(
    'Chest',
    '#188c77',
    [
      [0, 1.21, -0.137],
      [0, 1.026, -0.151],
      [0, 0.824, -0.139],
    ],
    0.005,
    12,
  )
  for (const sg of [-1, 1])
    g.tube(
      'Chest',
      '#a8e6c4',
      [
        [sg * 0.089, 1.256, -0.119],
        [sg * 0.091, 1.21, -0.154],
        [sg * 0.079, 1.15, -0.149],
      ],
      0.007,
      9,
    )
  for (let i = 0; i < 3; i++)
    g.fin(
      'Chest',
      orange,
      [0, 1.255 - i * 0.101, 0.104],
      [0, 1.17 - i * 0.101, 0.136],
      [0, 1.218 - i * 0.103, 0.249],
      0.033,
    )
  // Taper the padded tail along a bent centre line. The far half swings
  // on its own joint when the shopper steers or picks something up.
  const centre = new T.CatmullRomCurve3(
    [
      [0, 0.772, 0.067],
      [0.018, 0.734, 0.22],
      [0.056, 0.713, 0.35],
      [0.114, 0.726, 0.464],
      [0.158, 0.773, 0.552],
    ].map((p) => v(...p)),
  )
  const tail = new T.TubeGeometry(centre, 17, 1, 15, false),
    pos = tail.attributes.position
  for (let j = 0; j <= 17; j++) {
    const t = j / 17,
      centreline = centre.getPointAt(t),
      r = 0.104 * (1 - t) ** 0.68 + 0.003
    for (let k = 0; k <= 15; k++) {
      const i = j * 16 + k,
        point = v()
          .fromBufferAttribute(pos, i)
          .sub(centreline)
          .multiplyScalar(r)
          .add(centreline)
      pos.setXYZ(i, point.x, point.y, point.z)
    }
  }
  tail.computeVertexNormals()
  const first = g.p.length / 3
  g.put('Tail', teal, tail)
  for (let i = first; i < g.p.length / 3; i++) {
    const w = T.MathUtils.smoothstep(g.p[i * 3 + 2], 0.26, 0.38)
    g.j[i * 4 + 1] = names.indexOf('TailTip')
    g.w[i * 4] = 1 - w
    g.w[i * 4 + 1] = w
  }
  g.fin(
    'Tail',
    orange,
    [0.012, 0.814, 0.15],
    [0.041, 0.791, 0.277],
    [0.035, 0.888, 0.25],
    0.03,
  )
  g.fin(
    'TailTip',
    orange,
    [0.06, 0.774, 0.325],
    [0.098, 0.768, 0.443],
    [0.084, 0.837, 0.421],
    0.023,
  )
  // A little embroidered paw patch is visible over the right shoulder.
  const patch = orient(0, 0.42, -0.13)
  g.oval(
    'Chest',
    '#f3c275',
    0.114,
    1.112,
    0.112,
    0.055,
    0.059,
    0.011,
    patch,
    18,
  )
  g.oval('Chest', '#43796c', 0.116, 1.112, 0.119, 0.047, 0.05, 0.01, patch, 18)
  g.oval('Chest', cream, 0.119, 1.102, 0.13, 0.019, 0.015, 0.004, patch, 12)
  for (let j = 0; j < 3; j++)
    g.oval(
      'Chest',
      cream,
      0.104 + j * 0.013,
      1.123 + Math.sin((j * Math.PI) / 2) * 0.005,
      0.136 - j * 0.005,
      0.006,
      0.009,
      0.004,
      patch,
      10,
    )
  for (const sg of [-1, 1]) {
    for (let j = 0; j < 3; j++)
      g.oval(
        b,
        '#52ceab',
        sg * (0.196 + j * 0.009),
        1.527 - j * 0.029,
        0.102 - j * 0.013,
        0.017,
        0.01,
        0.012,
      )
    g.oval('Chest', '#5dccaa', sg * 0.143, 1.045, 0.087, 0.023, 0.012, 0.022)
  }
}
function duck(g) {
  const b = 'Head',
    orange = '#f58b31'
  hood(g, 'duck')
  hoodSeam(g, '#f8ce54')
  g.oval(
    b,
    orange,
    0,
    1.627,
    -0.188,
    0.191,
    0.038,
    0.159,
    orient(0.065, 0, 0),
    26,
  )
  for (const sg of [-1, 1]) {
    g.oval(b, ink, sg * 0.104, 1.682, -0.128, 0.024, 0.033, 0.017)
    g.oval(b, cream, sg * 0.103 - 0.006, 1.696, -0.142, 0.006, 0.007, 0.004)
    g.oval(b, '#b86825', sg * 0.041, 1.654, -0.283, 0.009, 0.004, 0.009)
  }
  for (let j = 0; j < 3; j++)
    g.oval(
      'Topper',
      '#f8c643',
      (j - 1) * 0.03,
      1.765 + (j % 2) * 0.017,
      0.028,
      0.027,
      0.069,
      0.03,
      orient(0.3, j * 0.3, (j - 1) * -0.35),
    )
  const orangeBand = '#e9873a'
  g.oval('Chest', '#435b78', 0, 1.149, 0.112, 0.185, 0.093, 0.042)
  g.oval('Chest', '#f3d498', 0, 1.132, 0.15, 0.14, 0.041, 0.01)
  g.oval('Chest', '#435b78', 0, 1.14, 0.153, 0.136, 0.039, 0.01)
  g.tube(
    'Chest',
    cream,
    [
      [-0.156, 1.127, 0.137],
      [-0.08, 1.1, 0.152],
      [0, 1.095, 0.157],
      [0.08, 1.1, 0.152],
      [0.156, 1.127, 0.137],
    ],
    0.005,
    16,
  )
  for (const sg of [-1, 1]) {
    g.oval(
      'Chest',
      '#e7a52a',
      sg * 0.127,
      0.947,
      -0.12,
      0.049,
      0.047,
      0.015,
      orient(0, -sg * 0.48, 0),
    )
    g.oval('Chest', cream, sg * 0.128, 0.968, -0.135, 0.011, 0.006, 0.006)
  }
  for (let j = 0; j < 5; j++)
    g.oval('Chest', '#eb8432', 0, 1.22 - j * 0.077, -0.141, 0.012, 0.014, 0.007)
  const stripe = ['#f4f2d5', '#64bec2']
  for (let j = 0; j < 8; j++) {
    const geo = new T.TorusGeometry(0.192, 0.047, 9, 7, Math.PI / 4 + 0.009)
    geo.rotateZ((j * Math.PI) / 4)
    geo.rotateX(Math.PI / 2)
    g.put('Pelvis', stripe[j % 2], geo, [0, 0.831, 0.01], [1, 1, 0.81])
  }
  g.oval(
    'Tail',
    orangeBand,
    0,
    0.819,
    0.192,
    0.07,
    0.047,
    0.065,
    orient(-0.45, 0, 0),
  )
}
function robot(g) {
  const b = 'Head',
    paper = '#d4a16c',
    edge = '#ab7752',
    tape = '#e9c48c',
    panel = '#445665',
    red = '#ec664f'
  g.box(b, paper, 0, 1.51, 0.121, 0.476, 0.4, 0.177, 0.023)
  for (const sg of [-1, 1]) {
    g.box(b, paper, sg * 0.218, 1.505, -0.039, 0.045, 0.395, 0.336, 0.015)
    g.box(b, edge, sg * 0.205, 1.493, -0.213, 0.043, 0.312, 0.031, 0.009)
    for (let j = 0; j < 3; j++)
      g.box(
        b,
        edge,
        sg * 0.239,
        1.516 - j * 0.025,
        0.039,
        0.009,
        0.009,
        0.065,
        0.003,
      )
    g.oval(b, panel, sg * 0.247, 1.531, -0.015, 0.025, 0.057, 0.056)
    g.oval(b, red, sg * 0.266, 1.531, -0.015, 0.011, 0.03, 0.029)
  }
  g.box(b, paper, 0, 1.699, -0.021, 0.477, 0.056, 0.432, 0.018)
  g.box(b, paper, 0, 1.639, -0.223, 0.469, 0.07, 0.033, 0.011)
  g.box(b, paper, 0, 1.34, -0.209, 0.463, 0.054, 0.036, 0.013)
  g.box(b, tape, 0, 1.73, -0.016, 0.063, 0.009, 0.417, 0.003)
  g.box(b, tape, 0, 1.666, 0.211, 0.063, 0.129, 0.009, 0.005)
  g.box(b, red, 0, 1.493, 0.214, 0.271, 0.07, 0.006, 0.004)
  for (const sg of [-1, 1]) {
    g.oval(b, cream, sg * 0.076, 1.493, 0.22, 0.019, 0.02, 0.006)
    g.oval(b, panel, sg * 0.073, 1.495, 0.228, 0.008, 0.009, 0.004)
  }
  const coil = []
  for (let i = 0; i <= 40; i++) {
    const a = (i * Math.PI) / 5
    coil.push([
      0.085 + 0.021 * Math.cos(a),
      1.735 + i * 0.0036,
      0.014 + 0.021 * Math.sin(a),
    ])
  }
  g.tube('Topper', panel, coil, 0.005, 42)
  g.oval('Topper', red, 0.107, 1.891, 0.013, 0.039, 0.039, 0.039)
  g.box('Chest', paper, 0, 1.026, 0, 0.415, 0.405, 0.294, 0.045)
  g.box(
    'Chest',
    tape,
    -0.073,
    1.045,
    0.15,
    0.052,
    0.363,
    0.01,
    0.004,
    orient(0, 0, 0.045),
  )
  g.box('Chest', panel, 0.026, 1.085, -0.15, 0.235, 0.117, 0.016, 0.015)
  for (let j = 0; j < 3; j++)
    g.oval(
      'Chest',
      ['#ef7760', '#f6cc52', '#74c6a6'][j],
      -0.039 + j * 0.064,
      1.085,
      -0.161,
      0.024,
      0.026,
      0.009,
    )
  g.box('Chest', edge, 0, 0.918, -0.151, 0.245, 0.012, 0.007, 0.003)
  g.oval('Tail', panel, 0, 1.01, 0.152, 0.054, 0.058, 0.025)
  g.limb('Tail', '#e5ab46', [0, 1.01, 0.148], [0, 1.01, 0.267], 0.022)
  for (const sg of [-1, 1])
    g.ring(
      'Tail',
      '#f2b54c',
      sg * 0.045,
      1.014,
      0.259,
      0.052,
      0.034,
      0.012,
      orient(0, 0, sg * 0.4),
    )
  for (const sg of [-1, 1])
    for (let j = 0; j < 2; j++)
      g.oval(
        'Forearm' + (sg < 0 ? 'L' : 'R'),
        cream,
        sg * (0.294 + j * 0.009),
        0.947 - j * 0.033,
        -0.006,
        0.06,
        0.014,
        0.056,
        orient(0, 0, -sg * 0.29),
      )
}
function space(g) {
  const b = 'Head',
    purple = '#8575b9',
    dark = '#504963',
    pink = '#e685a8',
    gold = '#ffc76a'
  hood(g, 'space')
  g.ring(b, '#7ec8ca', 0, 1.504, -0.148, 0.199, 0.204, 0.014)
  for (const sg of [-1, 1]) {
    g.oval(b, purple, sg * 0.231, 1.502, -0.001, 0.048, 0.087, 0.079)
    g.oval(b, pink, sg * 0.267, 1.502, -0.001, 0.02, 0.059, 0.052)
    g.oval(b, cream, sg * 0.282, 1.5, -0.001, 0.01, 0.028, 0.023)
  }
  g.tube(
    b,
    pink,
    [
      [0, 1.69, -0.113],
      [0, 1.752, -0.032],
      [0, 1.743, 0.05],
      [0, 1.682, 0.14],
      [0, 1.56, 0.197],
    ],
    0.019,
    18,
  )
  g.star(b, gold, 0.063, 1.536, 0.188, 0.045)
  g.ring(
    'Chest',
    purple,
    0,
    1.263,
    0,
    0.142,
    0.108,
    0.027,
    orient(Math.PI / 2, 0, 0),
  )
  g.box('Chest', dark, 0, 1.097, -0.137, 0.163, 0.137, 0.027, 0.023)
  g.box('Chest', '#84cfca', 0, 1.12, -0.154, 0.119, 0.04, 0.008, 0.01)
  for (let j = 0; j < 3; j++)
    g.oval(
      'Chest',
      [pink, gold, cream][j],
      -0.037 + j * 0.037,
      1.065,
      -0.154,
      0.011,
      0.012,
      0.006,
    )
  g.box('Chest', purple, 0, 1.055, 0.137, 0.259, 0.259, 0.069, 0.031)
  for (const sg of [-1, 1]) {
    const x = sg * 0.078
    g.oval('Chest', '#a8d6d6', x, 1.053, 0.201, 0.066, 0.152, 0.067)
    g.oval('Chest', purple, x, 1.043, 0.201, 0.067, 0.048, 0.068)
    g.oval('Chest', pink, x, 1.19, 0.202, 0.04, 0.024, 0.04)
    g.oval('Chest', gold, x, 0.91, 0.2, 0.045, 0.023, 0.045)
    g.fin(
      'Tail',
      '#ffb04f',
      [x, 0.91, 0.175],
      [x, 0.91, 0.227],
      [x, 0.81, 0.236],
      0.035,
    )
    g.oval(
      'Shin' + (sg < 0 ? 'L' : 'R'),
      purple,
      sg * 0.138,
      0.402,
      -0.07,
      0.055,
      0.053,
      0.018,
    )
  }
  g.star('Chest', cream, 0, 1.06, 0.233, 0.029)
}
function geometryFor(id) {
  if (!built.has(id)) {
    const g = new Pattern()
    body(g, id)
    face(g, id)
    ;({ dino, duck, robot, space })[id](g)
    built.set(id, g.finish(id))
  }
  return built.get(id)
}
export function warmCostumes() {
  for (const outfit of outfits) geometryFor(outfit.id)
}
export function costumeRig(choice) {
  const id = outfitFor(choice).id,
    model = new T.Group(),
    bones = {},
    joints = names.map((name, i) => {
      const bone = new T.Bone()
      bone.name = name
      bone.position.copy(positions[i])
      if (parents[i] >= 0) bone.position.sub(positions[parents[i]])
      bones[name] = bone
      return bone
    })
  joints.forEach((bone, i) =>
    (parents[i] < 0 ? model : joints[parents[i]]).add(bone),
  )
  if (id === 'robot') {
    bones.Tail.position.copy(v(0, 1.01, 0.148).sub(positions[0]))
  }
  model.updateMatrixWorld(true)
  const bodyMesh = new T.SkinnedMesh(geometryFor(id), cloth)
  model.add(bodyMesh)
  bodyMesh.bind(new T.Skeleton(joints))
  bodyMesh.castShadow = true
  bodyMesh.receiveShadow = true
  bodyMesh.frustumCulled = false
  return { model, bones }
}
