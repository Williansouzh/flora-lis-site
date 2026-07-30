/**
 * Ilustração SVG das páginas de erro — inline (nunca quebra por falta de asset).
 * 404 = flor murcha com pétalas caindo · 500 = vaso rachado com flor tombada.
 * Animações são CSS puro (float/sway/fall) e respeitam `prefers-reduced-motion`.
 * A cor de acento vem do design system da loja (`--color-primary`) com fallback.
 */
export function ErrorIllustration({ type }: { type: '404' | '500' }) {
  const label =
    type === '404'
      ? 'Ilustração de uma flor murcha com pétalas caindo'
      : 'Ilustração de um vaso rachado com uma flor tombada'

  return (
    <div className="relative h-[140px] w-[140px] md:h-[180px] md:w-[180px]">
      <style>{ILLUSTRATION_CSS}</style>
      <svg
        viewBox="0 0 120 132"
        role="img"
        aria-label={label}
        className="h-full w-full"
      >
        {type === '404' ? <WiltedFlower /> : <CrackedVase />}
      </svg>
    </div>
  )
}

function WiltedFlower() {
  return (
    <g>
      <ellipse cx="60" cy="122" rx="34" ry="4" fill="#000" opacity="0.05" />
      <g className="fl-sway" style={{ transformOrigin: '60px 120px' }}>
        <path
          d="M60 120 C60 98 51 84 71 66"
          fill="none"
          stroke="#8a9a7b"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <path
          d="M60 101 C49 97 43 101 41 109 C51 111 58 107 60 101 Z"
          fill="#8a9a7b"
          opacity="0.85"
        />
        <g className="fl-float" style={{ transformOrigin: '71px 62px' }}>
          <ellipse cx="71" cy="55" rx="7" ry="12" fill="#e6bcb4" transform="rotate(-20 71 63)" />
          <ellipse cx="71" cy="55" rx="7" ry="12" fill="#e6bcb4" transform="rotate(20 71 63)" />
          <ellipse cx="59" cy="63" rx="6" ry="11" fill="#d99ba2" transform="rotate(-58 59 63)" />
          <ellipse cx="83" cy="63" rx="6" ry="11" fill="#d99ba2" transform="rotate(58 83 63)" />
          <ellipse cx="71" cy="74" rx="6.5" ry="11" fill="#cf8f97" />
          <circle cx="71" cy="63" r="6.5" style={{ fill: 'var(--color-primary, #2D5016)' }} />
        </g>
      </g>
      <ellipse className="fl-fall" style={{ animationDelay: '0s' }} cx="51" cy="84" rx="4.5" ry="7" fill="#e6bcb4" />
      <ellipse className="fl-fall" style={{ animationDelay: '1.3s' }} cx="80" cy="90" rx="4" ry="6.5" fill="#d99ba2" />
      <ellipse className="fl-fall" style={{ animationDelay: '2.6s' }} cx="64" cy="96" rx="3.6" ry="6" fill="#eecac4" />
    </g>
  )
}

function CrackedVase() {
  return (
    <g>
      <ellipse cx="60" cy="122" rx="30" ry="4" fill="#000" opacity="0.05" />
      <g className="fl-sway" style={{ transformOrigin: '64px 80px' }}>
        <path
          d="M64 82 C71 66 86 61 98 66"
          fill="none"
          stroke="#8a9a7b"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <g className="fl-float" style={{ transformOrigin: '98px 60px' }}>
          <ellipse cx="98" cy="55" rx="6.5" ry="11" fill="#e6bcb4" transform="rotate(-22 98 62)" />
          <ellipse cx="98" cy="55" rx="6.5" ry="11" fill="#e6bcb4" transform="rotate(22 98 62)" />
          <ellipse cx="88" cy="64" rx="6" ry="10" fill="#d99ba2" transform="rotate(-62 88 64)" />
          <ellipse cx="108" cy="64" rx="6" ry="10" fill="#d99ba2" transform="rotate(62 108 64)" />
          <circle cx="98" cy="62" r="6" style={{ fill: 'var(--color-primary, #2D5016)' }} />
        </g>
      </g>
      <path d="M40 80 C40 104 47 118 60 118 C73 118 80 104 80 80 Z" fill="#cdbaa6" />
      <path d="M39 80 C39 75 81 75 81 80 C81 85 39 85 39 80 Z" fill="#bda88f" />
      <path
        d="M60 82 L55 92 L62 100 L57 112"
        fill="none"
        stroke="#7a6a58"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  )
}

const ILLUSTRATION_CSS = `
@keyframes fl-float { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
@keyframes fl-sway  { 0%,100% { transform: rotate(-2.5deg); } 50% { transform: rotate(2.5deg); } }
@keyframes fl-fall {
  0%   { transform: translateY(-6px) rotate(0deg); opacity: 0; }
  15%  { opacity: 1; }
  100% { transform: translateY(32px) rotate(115deg); opacity: 0; }
}
.fl-float { animation: fl-float 4.5s ease-in-out infinite; }
.fl-sway  { animation: fl-sway 6s ease-in-out infinite; }
.fl-fall  { animation: fl-fall 4s ease-in forwards infinite; }
@media (prefers-reduced-motion: reduce) {
  .fl-float, .fl-sway, .fl-fall { animation: none !important; }
  .fl-fall { opacity: 0.85; }
}
`
