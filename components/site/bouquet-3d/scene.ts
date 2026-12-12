/*
 * Cena 3D do "Monte sua cesta": flores geradas por código (sem fotos nem
 * modelos baixados), num recipiente, com o cartão pendurado no laço.
 *
 * Só este módulo importa `three`, e ele só é carregado sob demanda
 * (`bouquet-preview-lazy.tsx`): nada disso entra no first load da vitrine.
 *
 * Unidades: 1 = ~25 cm. O arranjo fica na origem, +Y para cima, câmera em +Z.
 */
import {
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  QuadraticBezierCurve3,
  Quaternion,
  RepeatWrapping,
  Scene,
  ShadowMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Material,
  type MeshPhysicalMaterialParameters,
} from 'three'
import type {
  CustomOrderColorPalette,
  CustomOrderContainer,
  CustomOrderSize,
} from '@/types/custom-order'

export const BOUQUET_FLOWERS = [
  'rosas',
  'girassois',
  'lirios',
  'orquideas',
  'hortensias',
] as const
export type BouquetFlower = (typeof BOUQUET_FLOWERS)[number]

export interface BouquetState {
  container: CustomOrderContainer
  size: CustomOrderSize
  flowers: BouquetFlower[]
  palettes: CustomOrderColorPalette[]
  /** Cor do laço; `null` = sem laço. */
  ribbon: string | null
  cardMessage: string
}

export interface BouquetScene {
  update(state: BouquetState, options?: { animate?: boolean }): void
  dispose(): void
}

const TAU = Math.PI * 2
const GOLDEN = 2.39996
const UP = new Vector3(0, 1, 0)

/** Aleatório determinístico: a mesma escolha desenha sempre o mesmo arranjo. */
function seeded(seed: number) {
  let s = seed
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

const shade = (hex: string, k: number) =>
  '#' + new Color(hex).multiplyScalar(k).getHexString()
const toward = (hex: string, other: string, t: number) =>
  '#' + new Color(hex).lerp(new Color(other), t).getHexString()

// ── Geometria ──────────────────────────────────────────────────────────

function merge(parts: BufferGeometry[]): BufferGeometry {
  let total = 0
  let indexCount = 0
  for (const g of parts) {
    total += g.attributes.position.count
    indexCount += g.index ? g.index.count : g.attributes.position.count
  }
  const pos = new Float32Array(total * 3)
  const nor = new Float32Array(total * 3)
  const col = new Float32Array(total * 3).fill(1)
  const index = new Uint32Array(indexCount)
  let o = 0
  let io = 0
  for (const g of parts) {
    const n = g.attributes.position.count
    pos.set(g.attributes.position.array as Float32Array, o * 3)
    nor.set(g.attributes.normal.array as Float32Array, o * 3)
    if (g.attributes.color)
      col.set(g.attributes.color.array as Float32Array, o * 3)
    if (g.index) {
      for (let i = 0; i < g.index.count; i++)
        index[io + i] = g.index.array[i] + o
      io += g.index.count
    } else {
      for (let i = 0; i < n; i++) index[io + i] = o + i
      io += n
    }
    o += n
    g.dispose()
  }
  const out = new BufferGeometry()
  out.setAttribute('position', new BufferAttribute(pos, 3))
  out.setAttribute('normal', new BufferAttribute(nor, 3))
  out.setAttribute('color', new BufferAttribute(col, 3))
  out.setIndex(new BufferAttribute(index, 1))
  return out
}

interface PetalShape {
  L?: number
  W?: number
  /** Bordas curvando para dentro. */
  cup?: number
  /** Curva para fora ao longo do comprimento. */
  bend?: number
  /** Ponta enrolando para trás. */
  curl?: number
  /** 0 = ponta redonda, 1 = pontuda. */
  tip?: number
  wave?: number
  crease?: number
  edge?: number
  base: string
  tipColor?: string
  nu?: number
  nv?: number
}

/** Pétala ou folha: comprimento em +Y, face para +Z (para fora da flor). */
function petal({
  L = 1,
  W = 0.5,
  cup = 0.3,
  bend = 0.1,
  curl = 0,
  tip = 0.5,
  wave = 0,
  crease = 0,
  edge = 0,
  base,
  tipColor,
  nu = 10,
  nv = 14,
}: PetalShape): BufferGeometry {
  const pos: number[] = []
  const col: number[] = []
  const ind: number[] = []
  const cb = new Color(base)
  const ct = new Color(tipColor ?? base)
  for (let j = 0; j <= nv; j++) {
    const v = j / nv
    const vv = Math.min(1, Math.pow(v, 0.62 + tip * 0.5))
    const round =
      Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.55) / 0.45, 2))) *
      Math.min(1, v * 3.2)
    const prof =
      (1 - tip) * (v < 0.55 ? Math.min(1, Math.pow(v / 0.55, 0.6)) : round) +
      tip * Math.pow(Math.sin(Math.PI * vv), 0.55 + tip * 0.9)
    const hw = (W / 2) * Math.max(prof, 0.02)
    for (let i = 0; i <= nu; i++) {
      const u = (i / nu) * 2 - 1
      let y = v * L
      let z =
        -cup * u * u * hw * 1.6 + bend * v * v * L - crease * Math.abs(u) * hw
      if (curl) {
        const k = Math.max(0, v - 0.55) / 0.45
        z += curl * k * k * L * 0.5
        y -= curl * k * k * k * L * 0.12
      }
      if (wave)
        z +=
          wave * Math.sin(u * 7 + v * 3) * Math.pow(Math.abs(u), 2) * hw * 0.25
      pos.push(u * hw, y, z)
      const c = cb
        .clone()
        .lerp(ct, Math.pow(v, 0.9))
        .multiplyScalar(1 - edge * Math.pow(Math.abs(u), 3) * 0.25)
      col.push(c.r, c.g, c.b)
    }
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i
      const b = a + 1
      const c = a + nu + 1
      const d = c + 1
      ind.push(a, c, b, b, c, d)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  g.setIndex(ind)
  g.computeVertexNormals()
  return g
}

/** tilt abre a partir do eixo (0 = fechada, π/2 = deitada); az gira em volta; r afasta do centro. */
function placed(
  g: BufferGeometry,
  {
    tilt,
    az,
    r = 0,
    y = 0,
    roll = 0,
  }: { tilt: number; az: number; r?: number; y?: number; roll?: number },
): BufferGeometry {
  const q = new Quaternion().setFromEuler(new Euler(tilt, az, roll, 'YXZ'))
  g.applyMatrix4(
    new Matrix4().compose(
      new Vector3(Math.sin(az) * r, y, Math.cos(az) * r),
      q,
      new Vector3(1, 1, 1),
    ),
  )
  return g
}

const petalMat = (opts: MeshPhysicalMaterialParameters = {}) =>
  new MeshPhysicalMaterial({
    vertexColors: true,
    side: DoubleSide,
    roughness: 0.62,
    metalness: 0,
    sheen: 0.28,
    sheenRoughness: 0.5,
    sheenColor: new Color('#fff4f0'),
    ...opts,
  })

const lathe = (pts: [number, number][], seg = 64) =>
  new LatheGeometry(
    pts.map(([x, y]) => new Vector2(x, y)),
    seg,
  )

// ── Texturas desenhadas em canvas ──────────────────────────────────────

function canvasTexture(
  w: number,
  h: number,
  draw: (x: CanvasRenderingContext2D) => void,
) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const ctx = cv.getContext('2d')
  if (ctx) draw(ctx)
  const t = new CanvasTexture(cv)
  t.colorSpace = SRGBColorSpace
  return t
}

function seedTexture() {
  return canvasTexture(512, 512, (x) => {
    const gr = x.createRadialGradient(256, 256, 20, 256, 256, 256)
    gr.addColorStop(0, '#5a6b2a')
    gr.addColorStop(0.25, '#4a2a12')
    gr.addColorStop(1, '#2a160a')
    x.fillStyle = gr
    x.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 1400; i++) {
      const r = Math.sqrt(i) * 6.6
      if (r > 250) break
      const a = i * GOLDEN
      x.fillStyle = i < 120 ? '#7a8a3a' : i % 3 ? '#3a2010' : '#6b4320'
      x.beginPath()
      x.ellipse(
        256 + Math.cos(a) * r,
        256 + Math.sin(a) * r,
        3.4,
        2.6,
        a,
        0,
        TAU,
      )
      x.fill()
    }
  })
}

function weaveTexture() {
  const t = canvasTexture(256, 128, (x) => {
    x.fillStyle = '#6b4320'
    x.fillRect(0, 0, 256, 128)
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 16; col++) {
        const px = col * 16 + (row % 2) * 8
        const py = row * 16
        const g = x.createLinearGradient(px, py, px, py + 14)
        g.addColorStop(0, '#d7a66b')
        g.addColorStop(0.5, '#b07a42')
        g.addColorStop(1, '#7d5027')
        x.fillStyle = g
        x.beginPath()
        x.ellipse(px + 8, py + 8, 9, 6.5, 0, 0, TAU)
        x.fill()
      }
    }
  })
  t.wrapS = t.wrapT = RepeatWrapping
  t.repeat.set(6, 3)
  t.anisotropy = 8
  return t
}

// ── Cores por paleta ───────────────────────────────────────────────────

type SolidPalette = Exclude<CustomOrderColorPalette, 'mix_colorido'>
const COLORS: Record<
  SolidPalette,
  Record<BouquetFlower, string[]> & { lip: string }
> = {
  brancas: {
    rosas: ['#f6eee2', '#fbf5ec'],
    lirios: ['#fbf4ea'],
    orquideas: ['#fbf7f2'],
    hortensias: ['#eef0ea', '#f7f3ea'],
    girassois: ['#f3c53a'],
    lip: '#d84a7a',
  },
  rosa_pastel: {
    rosas: ['#f0aebf', '#f6c9d2', '#e898ab'],
    lirios: ['#f3bfcb'],
    orquideas: ['#f0b8d0'],
    hortensias: ['#e6a9c4', '#cfaee0'],
    girassois: ['#f3c94a'],
    lip: '#c2185b',
  },
  vermelhas_vibrantes: {
    rosas: ['#b0102c', '#c81d3a', '#94091f'],
    lirios: ['#d4302a'],
    orquideas: ['#b21f6a'],
    hortensias: ['#c22a66', '#9c1a4c'],
    girassois: ['#f2aa00'],
    lip: '#f4d23a',
  },
  tons_outono: {
    rosas: ['#d77c36', '#c45e2a', '#e3a058'],
    lirios: ['#df7426'],
    orquideas: ['#d68a4a'],
    hortensias: ['#b0623a', '#9c7a3a'],
    girassois: ['#d98c12'],
    lip: '#7a1f12',
  },
}
const MIXED: SolidPalette[] = [
  'vermelhas_vibrantes',
  'rosa_pastel',
  'brancas',
  'tons_outono',
]

interface FlowerColor {
  c: string
  c2: string
  lip: string
}
function colorFor(
  kind: BouquetFlower,
  palette: CustomOrderColorPalette,
  i: number,
): FlowerColor {
  const pal = palette === 'mix_colorido' ? MIXED[i % MIXED.length] : palette
  const list = COLORS[pal][kind]
  return {
    c: list[i % list.length],
    c2: list[(i + 1) % list.length],
    lip: COLORS[pal].lip,
  }
}

/** Raio natural de cada flor (unidades do modelo), para escalar pela cúpula. */
const NATURAL: Record<BouquetFlower, number> = {
  rosas: 0.46,
  girassois: 0.6,
  lirios: 0.5,
  orquideas: 0.42,
  hortensias: 0.37,
}
const COUNT: Record<CustomOrderSize, number> = {
  pequeno: 5,
  medio: 8,
  grande: 12,
}
const DOME: Record<CustomOrderSize, number> = {
  pequeno: 0.8,
  medio: 0.95,
  grande: 1.1,
}

interface ContainerModel {
  group: Group
  rimY: number
  bowAt: Vector3 | null
  /** x, y (topo do cartão), z, giro em Y */
  cardAt: [number, number, number, number]
}

function disposeTree(o: Object3D, keep: Set<BufferGeometry>) {
  o.traverse((n) => {
    if (n instanceof Mesh) {
      if (!keep.has(n.geometry)) n.geometry.dispose()
      const mats: Material[] = Array.isArray(n.material)
        ? n.material
        : [n.material]
      mats.forEach((m) => m.dispose())
    }
  })
}

function castShadows(o: Object3D) {
  o.traverse((n) => {
    if (n instanceof Mesh) {
      n.castShadow = true
      n.receiveShadow = true
    }
  })
}

/**
 * Fábrica das cinco flores. Geometrias e texturas compartilhadas vivem aqui,
 * fora das flores, para não serem descartadas a cada troca de escolha.
 */
function flowerKit(rnd: () => number) {
  // Recursos compartilhados entre flores (não são descartados a cada troca).
  const seeds = seedTexture()
  const floretGeo = merge(
    [0, 1, 2, 3].map((i) =>
      placed(
        petal({
          L: 0.11,
          W: 0.105,
          cup: 0.35,
          tip: 0,
          curl: -0.15,
          base: '#ffffff',
          nu: 5,
          nv: 6,
        }),
        {
          tilt: 1.3,
          az: (i / 4) * TAU + 0.4,
          r: 0.006,
        },
      ),
    ),
  )
  const leafGeo = petal({
    L: 0.62,
    W: 0.36,
    cup: 0.18,
    bend: -0.14,
    curl: -0.2,
    tip: 0.75,
    crease: 0.3,
    base: '#3b5a31',
    tipColor: '#6f9450',
    nu: 8,
    nv: 12,
  })

  // ── Flores ──
  function rose(color: string): Group {
    const parts: BufferGeometry[] = []
    const deep = shade(color, 0.55)
    const light = toward(color, '#fff8f0', 0.12)
    for (let i = 0; i < 7; i++) {
      const t = i / 7
      parts.push(
        placed(
          petal({
            L: 0.2 + t * 0.06,
            W: 0.26,
            cup: 0.9,
            bend: 0.02,
            tip: 0.1,
            base: deep,
            tipColor: color,
            nu: 8,
            nv: 8,
          }),
          {
            tilt: 0.12 + t * 0.22,
            az: i * GOLDEN,
            r: 0.015 + t * 0.03,
          },
        ),
      )
    }
    const rings: [number, number, number, number, number][] = [
      [5, 0.42, 0.27, 0.32, 0.05],
      [6, 0.66, 0.32, 0.38, 0.22],
      [7, 0.92, 0.37, 0.43, 0.42],
      [8, 1.18, 0.41, 0.46, 0.62],
    ]
    rings.forEach(([n, tilt, L, W, curl], k) => {
      for (let i = 0; i < n; i++) {
        parts.push(
          placed(
            petal({
              L,
              W,
              cup: 0.7 - k * 0.12,
              bend: 0.04,
              curl,
              tip: 0,
              wave: 0.7,
              edge: 0.8,
              base: deep,
              tipColor: k === 3 ? light : color,
            }),
            {
              tilt: tilt + (rnd() - 0.5) * 0.12,
              az: (i / n) * TAU + k * 0.5 + rnd() * 0.2,
              r: 0.05 + k * 0.03,
              roll: (rnd() - 0.5) * 0.2,
            },
          ),
        )
      }
    })
    const sepals: BufferGeometry[] = []
    for (let i = 0; i < 5; i++) {
      sepals.push(
        placed(
          petal({
            L: 0.26,
            W: 0.07,
            cup: 0.2,
            tip: 1,
            curl: 0.4,
            base: '#3f6b35',
            tipColor: '#5d8a46',
            nu: 4,
            nv: 6,
          }),
          {
            tilt: 1.75,
            az: (i / 5) * TAU + 0.3,
            r: 0.04,
            y: -0.02,
          },
        ),
      )
    }
    const g = new Group()
    g.add(new Mesh(merge(parts), petalMat()))
    g.add(
      new Mesh(
        merge(sepals),
        new MeshStandardMaterial({
          vertexColors: true,
          side: DoubleSide,
          roughness: 0.7,
        }),
      ),
    )
    return g
  }

  function sunflower(color: string): Group {
    const parts: BufferGeometry[] = []
    const deep = shade(color, 0.7)
    for (let k = 0; k < 2; k++) {
      const n = 22
      for (let i = 0; i < n; i++) {
        parts.push(
          placed(
            petal({
              L: 0.42,
              W: 0.12,
              cup: 0.35,
              bend: -0.04,
              tip: 0.85,
              curl: 0.12,
              wave: 0.4,
              base: deep,
              tipColor: color,
              nu: 6,
              nv: 10,
            }),
            {
              tilt: 1.32 + k * 0.12 + (rnd() - 0.5) * 0.15,
              az: (i / n) * TAU + k * (TAU / n / 2),
              r: 0.2,
              y: -0.01 - k * 0.012,
              roll: (rnd() - 0.5) * 0.3,
            },
          ),
        )
      }
    }
    const g = new Group()
    g.add(new Mesh(merge(parts), petalMat({ sheen: 0.2 })))
    const discGeo = new SphereGeometry(0.24, 40, 12, 0, TAU, 0, Math.PI / 2)
    // o miolo é mapeado de cima: UV planos
    const p = discGeo.attributes.position
    const uv = discGeo.attributes.uv
    for (let i = 0; i < p.count; i++)
      uv.setXY(i, 0.5 + p.getX(i) / 0.5, 0.5 + p.getZ(i) / 0.5)
    const disc = new Mesh(
      discGeo,
      new MeshStandardMaterial({ map: seeds, roughness: 0.95 }),
    )
    disc.scale.y = 0.28
    g.add(disc)
    return g
  }

  function lily(color: string): Group {
    const parts: BufferGeometry[] = []
    const throat = toward(color, '#fff2b0', 0.5)
    for (let i = 0; i < 6; i++) {
      const inner = i % 2
      parts.push(
        placed(
          petal({
            L: 0.62 - inner * 0.04,
            W: inner ? 0.27 : 0.22,
            cup: 0.5,
            bend: 0,
            curl: 0.95,
            tip: 0.95,
            wave: 0.5,
            base: throat,
            tipColor: color,
            nu: 8,
            nv: 16,
          }),
          {
            tilt: 0.55,
            az: (i / 6) * TAU + inner * 0.05,
            r: 0.03,
          },
        ),
      )
    }
    const g = new Group()
    g.add(new Mesh(merge(parts), petalMat({ sheen: 0.4 })))
    const stalk = new MeshStandardMaterial({
      color: '#c9d58a',
      roughness: 0.6,
    })
    const anther = new MeshStandardMaterial({
      color: '#8a3a12',
      roughness: 0.8,
    })
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.5
      const curve = new QuadraticBezierCurve3(
        new Vector3(0, 0, 0),
        new Vector3(Math.sin(a) * 0.08, 0.28, Math.cos(a) * 0.08),
        new Vector3(Math.sin(a) * 0.2, 0.42, Math.cos(a) * 0.2),
      )
      g.add(new Mesh(new TubeGeometry(curve, 10, 0.006, 5), stalk))
      const an = new Mesh(new CapsuleGeometry(0.014, 0.05, 3, 6), anther)
      an.position.copy(curve.getPoint(1))
      an.rotation.set(0, a, Math.PI / 2)
      g.add(an)
    }
    return g
  }

  function orchid(color: string, lipColor: string): Group {
    const parts: BufferGeometry[] = []
    const pale = toward(color, '#ffffff', 0.25)
    const sepals: [number, number, number][] = [
      [0, 0.46, 0.2],
      [TAU / 3 + 0.25, 0.44, 0.19],
      [-TAU / 3 - 0.25, 0.44, 0.19],
    ]
    for (const [az, L, W] of sepals) {
      parts.push(
        placed(
          petal({
            L,
            W,
            cup: 0.25,
            bend: -0.05,
            tip: 0.55,
            base: pale,
            tipColor: color,
          }),
          { tilt: 1.45, az: az + Math.PI, r: 0.02 },
        ),
      )
    }
    for (const az of [1.15, -1.15]) {
      parts.push(
        placed(
          petal({
            L: 0.42,
            W: 0.46,
            cup: 0.18,
            bend: -0.06,
            tip: 0.05,
            wave: 0.3,
            base: toward(color, '#ffffff', 0.3),
            tipColor: color,
          }),
          {
            tilt: 1.5,
            az: az + Math.PI,
            r: 0.02,
            y: 0.005,
          },
        ),
      )
    }
    const g = new Group()
    g.add(new Mesh(merge(parts), petalMat({ sheen: 0.5, roughness: 0.5 })))
    g.add(
      new Mesh(
        placed(
          petal({
            L: 0.24,
            W: 0.2,
            cup: 1.1,
            bend: 0.25,
            tip: 0.2,
            base: '#f4d23a',
            tipColor: lipColor,
            nu: 8,
            nv: 10,
          }),
          { tilt: 1.1, az: Math.PI, r: 0.03, y: 0.02 },
        ),
        petalMat({ sheen: 0.4 }),
      ),
    )
    const column = new Mesh(
      new CapsuleGeometry(0.025, 0.06, 3, 8),
      new MeshStandardMaterial({ color: '#fbf7ef', roughness: 0.5 }),
    )
    column.position.set(0, 0.04, -0.02)
    column.rotation.x = 0.6
    g.add(column)
    return g
  }

  function hydrangea(color: string, color2: string): Group {
    const n = 64
    const mesh = new InstancedMesh(
      floretGeo,
      petalMat({ vertexColors: false, sheen: 0.5 }),
      n,
    )
    const m = new Matrix4()
    const c = new Color()
    const a = new Color(color)
    const b = new Color(color2)
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / (n - 1)) * 0.85
      const rr = Math.sqrt(1 - y * y)
      const th = i * GOLDEN
      const nrm = new Vector3(Math.cos(th) * rr, y, Math.sin(th) * rr)
      const p = nrm.clone().multiplyScalar(0.25)
      p.y *= 0.85
      const q = new Quaternion()
        .setFromUnitVectors(UP, nrm)
        .multiply(new Quaternion().setFromAxisAngle(UP, rnd() * TAU))
      const s = 0.9 + rnd() * 0.35
      m.compose(p, q, new Vector3(s, s, s))
      mesh.setMatrixAt(i, m)
      c.copy(a)
        .lerp(b, rnd())
        .multiplyScalar(0.82 + rnd() * 0.25)
      mesh.setColorAt(i, c)
    }
    const core = new Mesh(
      new SphereGeometry(0.235, 20, 12),
      new MeshStandardMaterial({ color: shade(color, 0.45), roughness: 0.9 }),
    )
    core.scale.y = 0.78
    const inner = new Group()
    inner.add(core, mesh)
    inner.position.y = -0.05
    const g = new Group()
    g.add(inner)
    return g
  }

  function flowerHead(kind: BouquetFlower, col: FlowerColor): Group {
    if (kind === 'rosas') return rose(col.c)
    if (kind === 'girassois') return sunflower(col.c)
    if (kind === 'lirios') return lily(col.c)
    if (kind === 'orquideas') return orchid(col.c, col.lip)
    return hydrangea(col.c, col.c2)
  }

  const shared = new Set<BufferGeometry>([floretGeo, leafGeo])
  return {
    floretGeo,
    leafGeo,
    shared,
    flowerHead,
    dispose() {
      floretGeo.dispose()
      leafGeo.dispose()
      seeds.dispose()
    },
  }
}

// ── A cena ─────────────────────────────────────────────────────────────

export function createBouquetScene(
  canvas: HTMLCanvasElement,
  {
    cardFont,
    reducedMotion = false,
  }: { cardFont: string; reducedMotion?: boolean },
): BouquetScene {
  const rnd = seeded(7)
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.outputColorSpace = SRGBColorSpace
  renderer.toneMapping = NeutralToneMapping
  renderer.toneMappingExposure = 0.92
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap

  const scene = new Scene()
  const camera = new PerspectiveCamera(30, 1, 0.1, 50)
  camera.position.set(0, 2.55, 6.3)
  camera.lookAt(0, 1.22, 0)

  // Ambiente suave para o reflexo do vidro e do cetim: uma esfera em degradê, pré-filtrada.
  {
    const env = new Scene()
    const g = new SphereGeometry(10, 32, 16)
    const col: number[] = []
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) / 10 + 1) / 2
      const c = new Color('#8a7a68').lerp(
        new Color('#fff6ea'),
        Math.pow(t, 0.8),
      )
      col.push(c.r, c.g, c.b)
    }
    g.setAttribute('color', new Float32BufferAttribute(col, 3))
    env.add(
      new Mesh(
        g,
        new MeshBasicMaterial({ vertexColors: true, side: BackSide }),
      ),
    )
    const panel = new Mesh(
      new PlaneGeometry(6, 4),
      new MeshBasicMaterial({ color: '#ffffff' }),
    )
    panel.position.set(4, 6, 5)
    panel.lookAt(0, 0, 0)
    env.add(panel)
    const pm = new PMREMGenerator(renderer)
    scene.environment = pm.fromScene(env, 0.04).texture
    scene.environmentIntensity = 0.42
    pm.dispose()
    disposeTree(env, new Set())
  }
  scene.add(new HemisphereLight('#fff4e6', '#8a7460', 0.35))
  const key = new DirectionalLight('#fff0dc', 2.1)
  key.position.set(3.2, 6, 4.5)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, {
    left: -3,
    right: 3,
    top: 4,
    bottom: -1.5,
  })
  key.shadow.bias = -0.0004
  key.shadow.normalBias = 0.02
  key.shadow.radius = 6
  scene.add(key)
  const fill = new DirectionalLight('#e4ecff', 0.55)
  fill.position.set(-4, 2.5, 3)
  scene.add(fill)
  const rim = new DirectionalLight('#ffffff', 0.9)
  rim.position.set(-1, 4, -5)
  scene.add(rim)
  const ground = new Mesh(
    new PlaneGeometry(14, 14),
    new ShadowMaterial({ opacity: 0.2 }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  scene.add(ground)

  const root = new Group()
  const arrangement = new Group()
  const leaves = new Group()
  root.add(arrangement, leaves)
  scene.add(root)

  const kit = flowerKit(rnd)
  const { leafGeo, flowerHead } = kit
  let weave: CanvasTexture | null = null
  const shared = kit.shared

  function bow(hex: string, at: Vector3): Group {
    const mat = new MeshPhysicalMaterial({
      color: hex,
      roughness: 0.35,
      sheen: 1,
      sheenColor: new Color('#ffffff'),
      sheenRoughness: 0.3,
      side: DoubleSide,
    })
    const g = new Group()
    for (const sgn of [-1, 1]) {
      const loop = new Mesh(new TorusGeometry(0.11, 0.028, 8, 32), mat)
      loop.scale.set(1.25, 0.7, 0.45)
      loop.position.set(sgn * 0.13, 0.02, 0)
      loop.rotation.z = sgn * 0.25
      g.add(loop)
      const tail = new Mesh(
        petal({ L: 0.3, W: 0.07, cup: 0.1, tip: 0, bend: 0.05, base: hex }),
        mat,
      )
      tail.rotation.set(0, 0, Math.PI + sgn * 0.45)
      tail.position.set(sgn * 0.02, -0.01, 0.01)
      g.add(tail)
    }
    const knot = new Mesh(new SphereGeometry(0.045, 16, 10), mat)
    knot.scale.z = 0.6
    g.add(knot)
    g.position.copy(at)
    g.lookAt(at.x * 2, at.y, at.z * 2)
    return g
  }

  // ── Recipientes ──
  function container(
    kind: CustomOrderContainer,
    ribbonHex: string | null,
  ): ContainerModel {
    const g = new Group()
    let rimY = 0.78
    let bowAt: Vector3 | null = null
    let cardAt: ContainerModel['cardAt'] = [0.72, 0.66, 0.9, -0.52]
    if (kind === 'cesta_vime') {
      weave ??= weaveTexture()
      const mat = new MeshStandardMaterial({
        map: weave,
        bumpMap: weave,
        bumpScale: 2.5,
        roughness: 0.85,
      })
      g.add(
        new Mesh(
          lathe([
            [0.001, 0.02],
            [0.82, 0.02],
            [0.9, 0.2],
            [1.02, 0.72],
            [1.04, 0.76],
          ]),
          mat,
        ),
      )
      const rimMat = new MeshStandardMaterial({
        map: weave,
        bumpMap: weave,
        bumpScale: 3,
        roughness: 0.8,
        color: '#c49a68',
      })
      const rimRing = new Mesh(new TorusGeometry(1.04, 0.065, 12, 96), rimMat)
      rimRing.rotation.x = Math.PI / 2
      rimRing.position.y = 0.77
      g.add(rimRing)
      const arc = new CatmullRomCurve3([
        new Vector3(-1.02, 0.78, 0),
        new Vector3(-0.95, 1.9, 0),
        new Vector3(0, 2.75, 0),
        new Vector3(0.95, 1.9, 0),
        new Vector3(1.02, 0.78, 0),
      ])
      g.add(new Mesh(new TubeGeometry(arc, 80, 0.055, 10), rimMat))
      bowAt = new Vector3(0, 0.77, 1.08)
      cardAt = [0.68, 0.64, 1.04, -0.5]
    } else if (kind === 'caixa') {
      const satin = new MeshPhysicalMaterial({
        color: '#4a1220',
        roughness: 0.5,
        sheen: 0.35,
        sheenColor: new Color('#9a4a5a'),
      })
      const body = new Group()
      body.add(
        new Mesh(new CylinderGeometry(0.98, 0.98, 0.74, 72, 1, true), satin),
      )
      const bottom = new Mesh(new CircleGeometry(0.98, 48), satin)
      bottom.rotation.x = -Math.PI / 2
      bottom.position.y = -0.37
      body.add(bottom)
      const lip = new Mesh(new TorusGeometry(0.985, 0.022, 8, 96), satin)
      lip.rotation.x = Math.PI / 2
      lip.position.y = 0.37
      body.add(lip)
      const gold = new Mesh(
        new CylinderGeometry(0.992, 0.992, 0.07, 72, 1, true),
        new MeshStandardMaterial({
          color: '#c4a06a',
          metalness: 0.85,
          roughness: 0.32,
        }),
      )
      gold.position.y = 0.06
      body.add(gold)
      body.position.y = 0.39
      g.add(body)
      rimY = 0.76
      bowAt = new Vector3(0, 0.45, 1.0)
      cardAt = [0.64, 0.6, 1.03, -0.52]
    } else if (kind === 'vaso') {
      // Vidro barato: transparente com reflexo do ambiente (transmissão real pesa demais em celular).
      const glass = new MeshPhysicalMaterial({
        color: '#dcebe8',
        roughness: 0.06,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
        side: DoubleSide,
        envMapIntensity: 1.6,
      })
      g.add(
        new Mesh(
          lathe([
            [0.001, 0],
            [0.5, 0],
            [0.56, 0.06],
            [0.62, 0.9],
            [0.6, 0.92],
            [0.555, 0.88],
            [0.5, 0.07],
            [0.001, 0.07],
          ]),
          glass,
        ),
      )
      g.add(
        new Mesh(
          lathe([
            [0.001, 0.07],
            [0.5, 0.07],
            [0.545, 0.55],
            [0.001, 0.55],
          ]),
          new MeshStandardMaterial({
            color: '#b9d8d0',
            roughness: 0.1,
            transparent: true,
            opacity: 0.28,
            depthWrite: false,
          }),
        ),
      )
      rimY = 0.9
      bowAt = new Vector3(0, 0.62, 0.64)
      cardAt = [0.54, 0.68, 0.7, -0.4]
    } else if (kind === 'buque_papel') {
      const kraft = new MeshStandardMaterial({
        color: '#c9a274',
        roughness: 0.92,
        side: DoubleSide,
      })
      const tissue = new MeshStandardMaterial({
        color: '#f4ece0',
        roughness: 0.9,
        side: DoubleSide,
      })
      const cone = (
        r: number,
        h: number,
        folds: number,
        amp: number,
        mat: Material,
        y0: number,
      ) => {
        const geo = lathe(
          [
            [0.04, 0],
            [r * 0.35, h * 0.35],
            [r * 0.75, h * 0.78],
            [r, h],
          ],
          96,
        )
        const p = geo.attributes.position
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i)
          const z = p.getZ(i)
          const y = p.getY(i)
          const a = Math.atan2(z, x)
          const k = 1 + Math.sin(a * folds) * amp * (y / h)
          p.setXYZ(
            i,
            x * k,
            y + Math.max(0, Math.sin(a * folds * 0.5)) * 0.08 * (y / h),
            z * k,
          )
        }
        geo.computeVertexNormals()
        const m = new Mesh(geo, mat)
        m.position.y = y0
        return m
      }
      g.add(cone(1.0, 1.45, 5, 0.06, tissue, -0.05))
      g.add(cone(0.92, 1.25, 4, 0.08, kraft, -0.08))
      rimY = 1.2
      bowAt = new Vector3(0, 0.48, 0.38)
      cardAt = [0.5, 0.66, 0.56, -0.42]
    } else {
      const clay = new MeshStandardMaterial({
        color: '#b8613a',
        roughness: 0.88,
      })
      g.add(
        new Mesh(
          lathe([
            [0.001, 0],
            [0.62, 0],
            [0.86, 0.62],
            [0.95, 0.64],
            [0.97, 0.8],
            [0.9, 0.82],
            [0.84, 0.66],
          ]),
          clay,
        ),
      )
      rimY = 0.8
    }
    // Musgo por cima, para nada parecer oco.
    if (kind !== 'vaso' && kind !== 'buque_papel') {
      const moss = new Mesh(
        new CircleGeometry(kind === 'caixa' ? 0.96 : 1.0, 48),
        new MeshStandardMaterial({ color: '#3e4a2a', roughness: 1 }),
      )
      moss.rotation.x = -Math.PI / 2
      moss.position.y = rimY - 0.05
      g.add(moss)
    }
    if (bowAt && ribbonHex) g.add(bow(ribbonHex, bowAt))
    castShadows(g)
    return { group: g, rimY, bowAt, cardAt }
  }

  // ── Cartão ──
  const cardCanvas = document.createElement('canvas')
  cardCanvas.width = 512
  cardCanvas.height = 400
  const cardTex = new CanvasTexture(cardCanvas)
  cardTex.colorSpace = SRGBColorSpace
  cardTex.anisotropy = 8
  const card = new Group()
  {
    const edge = new MeshStandardMaterial({ color: '#efe4d2' })
    const paper = new Mesh(new BoxGeometry(0.62, 0.48, 0.006), [
      edge,
      edge,
      edge,
      edge,
      new MeshStandardMaterial({
        map: cardTex,
        roughness: 0.9,
        emissive: '#ffffff',
        emissiveMap: cardTex,
        emissiveIntensity: 0.38,
      }),
      new MeshStandardMaterial({ color: '#f5ecdf', roughness: 0.9 }),
    ])
    paper.position.y = -0.24
    castShadows(paper)
    card.add(paper)
  }
  let cardText: string | null = null
  let cardString: Mesh | null = null

  function wrapLines(x: CanvasRenderingContext2D, text: string, max: number) {
    const out: string[] = []
    for (const para of text.split('\n')) {
      let line = ''
      for (const w of para.split(/\s+/)) {
        const t = line ? `${line} ${w}` : w
        if (x.measureText(t).width > max && line) {
          out.push(line)
          line = w
        } else line = t
      }
      out.push(line)
    }
    return out
  }

  function drawCard(text: string) {
    const x = cardCanvas.getContext('2d')
    if (!x) return
    x.fillStyle = '#fbf5ea'
    x.fillRect(0, 0, 512, 400)
    const g = x.createLinearGradient(0, 0, 0, 400)
    g.addColorStop(0, 'rgba(255,255,255,.4)')
    g.addColorStop(1, 'rgba(120,90,60,.08)')
    x.fillStyle = g
    x.fillRect(0, 0, 512, 400)
    x.fillStyle = '#d9c9b0'
    x.beginPath()
    x.arc(256, 34, 11, 0, TAU)
    x.fill()
    // Diminui a letra até a mensagem caber (até 300 caracteres).
    let size = 64
    let lines: string[]
    do {
      x.font = `500 ${size}px ${cardFont}`
      lines = wrapLines(x, text, 440)
      size -= 4
    } while (lines.length * size * 1.08 > 300 && size > 22)
    size += 4
    x.fillStyle = '#26304f'
    x.textBaseline = 'top'
    const lh = size * 1.08
    const top = 70 + Math.max(0, (300 - lines.length * lh) / 2)
    lines.forEach((l, i) => x.fillText(l, 36, top + i * lh, 440))
    cardTex.needsUpdate = true
  }
  document.fonts?.load(`500 48px ${cardFont}`).then(
    () => {
      if (cardText) {
        drawCard(cardText)
        requestRender()
      }
    },
    () => {},
  )

  function placeCard(text: string) {
    if (cardString) {
      root.remove(cardString)
      cardString.geometry.dispose()
      cardString = null
    }
    if (!text || !cont) {
      root.remove(card)
      cardText = null
      return
    }
    if (text !== cardText) {
      cardText = text
      drawCard(text)
    }
    const [x, y, z, ry] = cont.cardAt
    card.position.set(x, y, z)
    card.rotation.set(0.05, ry, 0.07)
    root.add(card)
    root.updateMatrixWorld()
    const to = root.worldToLocal(
      card.localToWorld(new Vector3(0, -0.04, 0.004)),
    )
    const from = cont.bowAt
      ? cont.bowAt.clone()
      : new Vector3(x - 0.2, cont.rimY, z - 0.1)
    const mid = from.clone().lerp(to, 0.5)
    mid.y -= 0.1
    mid.z += 0.06
    cardString = new Mesh(
      new TubeGeometry(new QuadraticBezierCurve3(from, mid, to), 16, 0.005, 4),
      new MeshStandardMaterial({ color: '#8a6a4a', roughness: 0.9 }),
    )
    root.add(cardString)
  }

  // ── Montagem ──
  let cont: ContainerModel | null = null
  let containerKey = ''
  let current = new Map<string, Group>()
  let animating: Group[] = []
  const startAt = new WeakMap<Group, number>()

  function update(
    state: BouquetState,
    { animate = true }: { animate?: boolean } = {},
  ) {
    const kinds = state.flowers.length
      ? state.flowers
      : (['rosas', 'hortensias', 'lirios'] as BouquetFlower[])
    const pals = state.palettes.length
      ? state.palettes
      : (['rosa_pastel'] as CustomOrderColorPalette[])
    const ck = `${state.container}|${state.ribbon ?? ''}`
    if (ck !== containerKey || !cont) {
      if (cont) {
        root.remove(cont.group)
        disposeTree(cont.group, shared)
      }
      cont = container(state.container, state.ribbon)
      root.add(cont.group)
      containerKey = ck
    }
    // Cúpula do arranjo: as flores se espalham por uma calota (espiral de
    // Fibonacci), com tamanho calculado para encostarem sem se esconderem.
    const n = COUNT[state.size]
    const wrap = state.container === 'buque_papel'
    const vase = state.container === 'vaso'
    const Rd = DOME[state.size] * (vase ? 0.8 : wrap ? 1.02 : 1)
    const center = new Vector3(
      0,
      cont.rimY + (wrap ? -0.08 : vase ? -0.06 : -0.18),
      0.05,
    )
    const THMAX = 1.25
    const d = Math.sqrt((TAU * Rd * Rd * (1 - Math.cos(THMAX))) / n) * 1.12
    const dome = (i: number, total: number, shrink = 1) => {
      const t = (i + 0.5) / total
      const th = Math.acos(1 - t * (1 - Math.cos(THMAX)))
      const ph = i * GOLDEN + 1.2
      const nrm = new Vector3(
        Math.sin(th) * Math.sin(ph),
        Math.cos(th),
        Math.sin(th) * Math.cos(ph),
      )
      const p = new Vector3(nrm.x * Rd, nrm.y * Rd * 0.74, nrm.z * Rd * 0.9)
        .multiplyScalar(shrink)
        .add(center)
      return { p, nrm }
    }
    const now = performance.now()
    const next = new Map<string, Group>()
    for (let i = 0; i < n; i++) {
      const kind = kinds[i % kinds.length]
      const col = colorFor(kind, pals[i % pals.length], i)
      const id = `${i}|${kind}|${col.c}|${state.container}|${state.size}`
      let obj = current.get(id)
      if (!obj) {
        const { p, nrm } = dome(i, n)
        obj = new Group()
        const h = flowerHead(kind, col)
        h.scale.setScalar((d / 2 / NATURAL[kind]) * 1.08)
        const face = nrm
          .clone()
          .add(new Vector3(0, 0, kind === 'orquideas' ? 0.9 : 0.3))
          .normalize()
        h.quaternion.setFromUnitVectors(UP, face)
        h.rotateY(rnd() * TAU)
        obj.add(h)
        obj.position.copy(p)
        if (vase) {
          // haste até o fundo: aparece pelo vidro
          const end = new Vector3(p.x * 0.25, 0.12, p.z * 0.25).sub(p)
          const stem = new Mesh(
            new CylinderGeometry(0.016, 0.02, end.length(), 6),
            new MeshStandardMaterial({ color: '#4f7a3c', roughness: 0.7 }),
          )
          stem.position.copy(end).multiplyScalar(0.5)
          stem.quaternion.setFromUnitVectors(UP, end.clone().normalize())
          obj.add(stem)
        }
        castShadows(obj)
        if (animate && !reducedMotion) {
          obj.scale.setScalar(0.001)
          startAt.set(obj, now + i * 40)
          animating.push(obj)
        }
        arrangement.add(obj)
      }
      next.set(id, obj)
    }
    current.forEach((obj, id) => {
      if (!next.has(id)) {
        arrangement.remove(obj)
        disposeTree(obj, shared)
      }
    })
    current = next

    // Folhagem: coroa de folhas largas saindo por baixo, e algumas entre as flores.
    for (const l of [...leaves.children]) {
      leaves.remove(l)
      if (l instanceof Mesh) (l.material as Material).dispose()
    }
    const ring = Math.round(7 + n * 0.6)
    for (let i = 0; i < ring + Math.round(n / 2); i++) {
      const l = new Mesh(
        leafGeo,
        new MeshStandardMaterial({
          vertexColors: true,
          side: DoubleSide,
          roughness: 0.5,
        }),
      )
      let dir: Vector3
      let k: number
      if (i < ring) {
        const ph = (i / ring) * TAU + rnd() * 0.3
        dir = new Vector3(
          Math.sin(ph),
          0.35 - rnd() * 0.35,
          Math.cos(ph),
        ).normalize()
        l.position.set(
          Math.sin(ph) * Rd * 0.72,
          center.y + 0.12,
          Math.cos(ph) * Rd * 0.66 + center.z,
        )
        k = (d / 0.9) * (1 + rnd() * 0.3)
      } else {
        const g = dome(i * 3 + 1, (ring + n) * 3, 0.82)
        dir = g.nrm
          .clone()
          .add(new Vector3(0, 0, 0.2))
          .normalize()
        l.position.copy(g.p)
        k = (d / 1.15) * (0.9 + rnd() * 0.2)
      }
      l.quaternion.setFromUnitVectors(UP, dir)
      l.rotateY(rnd() * 0.8 - 0.4 + Math.PI / 2)
      l.scale.setScalar(k)
      l.castShadow = true
      l.receiveShadow = true
      leaves.add(l)
    }
    placeCard(state.cardMessage.trim())
    requestRender()
  }

  // ── Arrastar para girar ──
  let rotY = 0
  let vel = 0
  let dragging = false
  let lastX = 0
  let raf = 0
  const onDown = (e: PointerEvent) => {
    dragging = true
    lastX = e.clientX
    vel = 0
    canvas.setPointerCapture(e.pointerId)
  }
  const onMove = (e: PointerEvent) => {
    if (!dragging) return
    vel = (e.clientX - lastX) * 0.008
    lastX = e.clientX
    rotY += vel
    requestRender()
  }
  const onUp = () => {
    dragging = false
    requestRender()
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    rotY += e.key === 'ArrowLeft' ? -0.3 : 0.3
    requestRender()
  }
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointercancel', onUp)
  canvas.addEventListener('keydown', onKey)

  function resize() {
    const w = canvas.clientWidth || 520
    const h = canvas.clientHeight || 560
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    requestRender()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)

  // Cresce passando um pouco do tamanho e volta.
  const ease = (t: number) =>
    1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2)
  function frame(now: number) {
    raf = 0
    let busy = false
    animating = animating.filter((o) => {
      const t = Math.min(1, Math.max(0, (now - (startAt.get(o) ?? now)) / 650))
      o.scale.setScalar(Math.max(0.001, ease(t)))
      if (t < 1) {
        busy = true
        return true
      }
      o.scale.setScalar(1)
      return false
    })
    if (!dragging && Math.abs(vel) > 0.0005 && !reducedMotion) {
      rotY += vel
      vel *= 0.92
      busy = true
    }
    root.rotation.y = rotY
    renderer.render(scene, camera)
    if (busy || dragging) requestRender()
  }
  function requestRender() {
    if (!raf) raf = requestAnimationFrame(frame)
  }

  resize()
  return {
    update,
    dispose() {
      cancelAnimationFrame(raf)
      observer.disconnect()
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      canvas.removeEventListener('keydown', onKey)
      disposeTree(scene, new Set())
      kit.dispose()
      weave?.dispose()
      cardTex.dispose()
      scene.environment?.dispose()
      renderer.dispose()
    },
  }
}

/**
 * Miniaturas das flores para os botões de escolha, renderizadas uma vez num
 * canvas fora da tela. Devolve data URLs; `{}` se não houver WebGL.
 */
export function renderFlowerThumbs(
  size = 128,
): Partial<Record<BouquetFlower, string>> {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  let renderer: WebGLRenderer
  try {
    renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    })
  } catch {
    return {}
  }
  renderer.outputColorSpace = SRGBColorSpace
  renderer.toneMapping = NeutralToneMapping
  renderer.toneMappingExposure = 0.95
  renderer.setSize(size, size, false)
  const scene = new Scene()
  scene.add(new HemisphereLight('#fff4e6', '#8a7460', 0.9))
  const key = new DirectionalLight('#fff0dc', 2.2)
  key.position.set(2, 4, 4)
  scene.add(key)
  const camera = new PerspectiveCamera(30, 1, 0.1, 20)
  camera.position.set(0, 0.4, 3.2)
  camera.lookAt(0, 0, 0)
  const out: Partial<Record<BouquetFlower, string>> = {}
  const kit = flowerKit(seeded(11))
  try {
    for (const kind of BOUQUET_FLOWERS) {
      const h = kit.flowerHead(
        kind,
        colorFor(kind, 'rosa_pastel', kind === 'hortensias' ? 1 : 0),
      )
      h.scale.setScalar(0.5 / NATURAL[kind])
      h.rotation.x = 0.85
      scene.add(h)
      renderer.render(scene, camera)
      out[kind] = canvas.toDataURL('image/png')
      scene.remove(h)
      disposeTree(h, kit.shared)
    }
  } finally {
    kit.dispose()
    renderer.dispose()
  }
  return out
}
