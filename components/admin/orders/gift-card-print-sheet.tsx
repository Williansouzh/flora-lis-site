'use client'

import { useState } from 'react'
import { GiftCardMessage } from '@/components/gift-card/gift-card-message'
import { caveat } from '@/components/gift-card/fonts'
import styles from '@/components/gift-card/gift-card.module.css'
import { giftCardBackImage, type GiftCardTemplateSnapshot } from '@/types/gift-card'
import { ToggleField } from '@/components/ui/toggle-field'

interface Props {
  template: GiftCardTemplateSnapshot
  to: string
  message: string
  from: string
  labels: { showBackground: string; toLine: string; fromLine: string }
}

/**
 * O verso do cartão no tamanho real (mm). O fundo aparece só na tela, como
 * guia: na impressora vai apenas a mensagem, sobre o cartão de verdade.
 * O texto usa a mesma área e o mesmo ajuste de tamanho da prévia do checkout.
 */
export function GiftCardPrintSheet({ template, to, message, from, labels }: Props) {
  const [background, setBackground] = useState(true)
  const size = `${template.widthMm}mm ${template.heightMm}mm`
  return (
    <div className={caveat.variable}>
      <style>{`@media print { @page { size: ${size}; margin: 0; } html, body { background: #fff; } }`}</style>
      <ToggleField
        id="gift-card-background"
        label={labels.showBackground}
        checked={background}
        onCheckedChange={setBackground}
        className="mb-6 print:hidden"
      />
      <div
        className="relative mx-auto bg-white shadow-md ring-1 ring-black/5 print:mx-0 print:shadow-none print:ring-0 print:[background-image:none!important]"
        style={{
          width: `${template.widthMm}mm`,
          height: `${template.heightMm}mm`,
          backgroundImage: background ? `url("${giftCardBackImage(template)}")` : undefined,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <div className={styles.backContent}>
          <GiftCardMessage template={template} to={to} message={message} from={from} labels={labels} still />
        </div>
      </div>
    </div>
  )
}
