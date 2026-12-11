import localFont from 'next/font/local'

/*
 * Letra manuscrita do cartão "escrito à mão". Caveat (SIL OFL), só o subconjunto
 * latino — cobre ç, ã, é, ê do português e ñ do espanhol. Arquivo local pelo
 * mesmo motivo das outras fontes (ver app/layout.tsx): o build não depende de
 * baixar nada do Google. Declarada aqui, e não no layout, para que só as telas
 * do cartão carreguem os 75 KB.
 */
export const caveat = localFont({
  src: '../../app/fonts/caveat.woff2',
  weight: '400 700',
  variable: '--font-caveat',
  preload: false,
  display: 'swap',
})
