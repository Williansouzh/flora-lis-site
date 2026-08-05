import { FLOWER_LABELS, type FlowerKind } from '@/types/loyalty'

/**
 * As flores do jardim, em SVG puro.
 *
 * Nada de imagem: o jardim aparece na área do cliente, que já carrega pedidos
 * e carteira, e seis PNGs decorativos custariam mais bytes do que todo o resto
 * da página. Cada flor é um punhado de paths que herdam a cor por prop, então
 * o jardim se veste com a paleta do tema da loja em vez de trazer a sua.
 *
 * Cada desenho é `aria-hidden`: quem descreve a flor é o texto ao lado, no
 * componente do jardim — repetir "Rosa" no leitor de tela seria ruído.
 */

interface FlowerProps {
  kind: FlowerKind
  /** Cor das pétalas. Aceita qualquer valor CSS, inclusive `var(--rosa)`. */
  color?: string
  /** Cor do caule e das folhas. */
  stemColor?: string
  size?: number
  className?: string
}

export function FlowerSvg({
  kind,
  color = 'var(--rosa, #e8a0b4)',
  stemColor = 'var(--musgo, #7d8f69)',
  size = 48,
  className,
}: FlowerProps) {
  return (
    <svg
      viewBox="0 0 48 64"
      width={size}
      height={(size * 64) / 48}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <title>{FLOWER_LABELS[kind]}</title>
      <Stem kind={kind} color={stemColor} />
      <Bloom kind={kind} color={color} />
    </svg>
  )
}

function Stem({ kind, color }: { kind: FlowerKind; color: string }) {
  if (kind === 'suculenta') return null
  return (
    <g stroke={color} strokeWidth="2" fill="none" strokeLinecap="round">
      <path d="M24 30 L24 60" />
      <path d="M24 44 C18 42 15 38 15 34 C20 34 23 38 24 44 Z" fill={color} stroke="none" />
      <path d="M24 50 C30 48 33 44 33 40 C28 40 25 44 24 50 Z" fill={color} stroke="none" />
    </g>
  )
}

function Bloom({ kind, color }: { kind: FlowerKind; color: string }) {
  switch (kind) {
    case 'rosa':
      return (
        <g>
          <circle cx="24" cy="20" r="12" fill={color} opacity="0.35" />
          <circle cx="24" cy="20" r="8" fill={color} opacity="0.6" />
          <circle cx="24" cy="20" r="4.5" fill={color} />
          <path
            d="M24 16 A4 4 0 0 1 28 20 A4 4 0 0 1 24 24"
            fill="none"
            stroke="var(--card, #fff)"
            strokeWidth="1.2"
            opacity="0.7"
          />
        </g>
      )
    case 'girassol':
      return (
        <g>
          {Array.from({ length: 12 }).map((_, index) => (
            <ellipse
              key={index}
              cx="24"
              cy="9"
              rx="3"
              ry="7"
              fill={color}
              transform={`rotate(${index * 30} 24 20)`}
            />
          ))}
          <circle cx="24" cy="20" r="6" fill="var(--bordo, #7a2e3d)" />
        </g>
      )
    case 'orquidea':
      return (
        <g>
          <ellipse cx="16" cy="16" rx="6" ry="8" fill={color} opacity="0.75" />
          <ellipse cx="32" cy="16" rx="6" ry="8" fill={color} opacity="0.75" />
          <ellipse cx="24" cy="26" rx="7" ry="6" fill={color} />
          <ellipse cx="24" cy="18" rx="3.5" ry="4" fill="var(--card, #fff)" opacity="0.85" />
        </g>
      )
    case 'lavanda':
      return (
        <g fill={color}>
          {Array.from({ length: 7 }).map((_, index) => (
            <ellipse
              key={index}
              cx={index % 2 === 0 ? 21 : 27}
              cy={8 + index * 3.5}
              rx="3.4"
              ry="2.6"
              opacity={0.55 + index * 0.06}
            />
          ))}
        </g>
      )
    case 'lirio':
      return (
        <g>
          {[0, 72, 144, 216, 288].map((angle) => (
            <path
              key={angle}
              d="M24 20 C21 12 22 6 24 4 C26 6 27 12 24 20 Z"
              fill={color}
              transform={`rotate(${angle} 24 20)`}
            />
          ))}
          <circle cx="24" cy="20" r="2.5" fill="var(--dourado, #c9a227)" />
        </g>
      )
    case 'suculenta':
      return (
        <g>
          {[0, 60, 120, 180, 240, 300].map((angle) => (
            <ellipse
              key={angle}
              cx="24"
              cy="30"
              rx="5"
              ry="11"
              fill={color}
              opacity="0.55"
              transform={`rotate(${angle} 24 38)`}
            />
          ))}
          <circle cx="24" cy="38" r="4" fill={color} />
          <path
            d="M14 50 L34 50 L32 60 L16 60 Z"
            fill="var(--musgo, #7d8f69)"
            opacity="0.4"
          />
        </g>
      )
  }
}

/**
 * Cova vazia: o lugar onde uma flor ainda não foi plantada. Mostrar o vazio é
 * o que transforma o jardim em objetivo — um jardim só com o que já existe não
 * dá ao cliente nenhuma razão para voltar.
 */
export function EmptyPlot({ size = 48 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 48 64"
      width={size}
      height={(size * 64) / 48}
      aria-hidden="true"
      focusable="false"
    >
      <circle
        cx="24"
        cy="24"
        r="11"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray="3 4"
        opacity="0.45"
      />
      <path
        d="M14 54 L34 54"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.3"
      />
    </svg>
  )
}
