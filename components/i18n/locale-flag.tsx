import type { Locale } from '@/types/i18n'

/**
 * Bandeira de cada idioma, em SVG inline.
 *
 * NÃO é emoji. `🇧🇷` depende de o sistema ter uma fonte com bandeiras, e o
 * Windows não tem nenhuma — lá o emoji cai para as duas letras do código
 * ("BR"), que é exatamente o rótulo que a bandeira deveria substituir. SVG
 * desenha igual em todo lugar e ainda acompanha o tamanho da fonte.
 *
 * O desenho é SIMPLIFICADO de propósito: a bandeira aparece a 16px de altura,
 * onde as 50 estrelas dos EUA e a esfera armilar do Brasil viram borrão. O que
 * precisa sobreviver nesse tamanho é a assinatura de cor e a divisão do campo.
 */

/**
 * `es-419` é "espanhol da América Latina" — uma REGIÃO, sem bandeira própria.
 * O México entra como representante por ser o maior país da região em falantes;
 * a Espanha estaria errada (é `es-ES`, outro idioma no CLDR). Trocar de país é
 * mudar este mapa e mais nada.
 */
const FLAGS: Record<Locale, { title: string; svg: React.ReactNode }> = {
  'pt-BR': {
    title: 'Brasil',
    svg: (
      <>
        <rect width="20" height="14" fill="#009B3A" />
        <path d="M10 1.6 18.2 7 10 12.4 1.8 7Z" fill="#FEDF00" />
        <circle cx="10" cy="7" r="3.1" fill="#002776" />
        <path d="M6.9 6.2c2 -.8 4.4 -.6 6.2 .5" stroke="#fff" strokeWidth=".9" fill="none" />
      </>
    ),
  },
  'en-US': {
    title: 'Estados Unidos',
    svg: (
      <>
        <rect width="20" height="14" fill="#fff" />
        {[0, 2, 4, 6, 8, 10, 12].map((y) => (
          <rect key={y} y={y} width="20" height="1" fill="#B22234" />
        ))}
        <rect width="9" height="7" fill="#3C3B6E" />
        {[1.5, 4.5, 7.5].map((cy) =>
          [1.5, 4, 6.5].map((cx) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r=".55" fill="#fff" />
          )),
        )}
      </>
    ),
  },
  'es-419': {
    title: 'México',
    svg: (
      <>
        <rect width="20" height="14" fill="#fff" />
        <rect width="6.7" height="14" fill="#006847" />
        <rect x="13.3" width="6.7" height="14" fill="#CE1126" />
        <circle cx="10" cy="7" r="1.8" fill="none" stroke="#9B6A34" strokeWidth=".9" />
      </>
    ),
  },
}

/**
 * O `title` nomeia o PAÍS, não o idioma, e some para o leitor de tela quando o
 * componente é decorativo: quem usa leitor já ouve o nome do idioma no texto
 * ao lado, e "Brasil, Português (Brasil)" é a mesma informação dita duas vezes.
 */
export function LocaleFlag({
  locale,
  className,
}: {
  locale: Locale
  className?: string
}) {
  const flag = FLAGS[locale]
  if (!flag) return null

  return (
    <svg
      viewBox="0 0 20 14"
      aria-hidden
      focusable="false"
      className={className}
      /* A borda impede que o campo branco da bandeira suma no fundo claro. */
      style={{ borderRadius: '2px', boxShadow: 'inset 0 0 0 1px rgb(0 0 0 / 0.15)' }}
    >
      {flag.svg}
    </svg>
  )
}
