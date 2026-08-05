'use client'

import { useState } from 'react'
import { Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

export interface ReviewableItem {
  productId: string
  name: string
  variantLabel: string | null
  reviewed: boolean
}

export interface ReviewOccasionOption {
  value: string
  label: string
}

/**
 * Formulário de avaliação de um item entregue.
 *
 * A prova de compra é o par pedido + token que o cliente já usa para
 * acompanhar a entrega, então quem comprou sem conta consegue avaliar. O nome
 * exibido vem do pedido, e não daqui: campo de nome livre numa avaliação
 * pública é convite para se passar por outra pessoa.
 */
export function ReviewForm({
  orderId,
  token,
  item,
  occasions,
}: {
  orderId: string
  token: string
  item: ReviewableItem
  occasions: ReviewOccasionOption[]
}) {
  const [rating, setRating] = useState(0)
  const [text, setText] = useState('')
  const [photoUrl, setPhotoUrl] = useState('')
  const [occasion, setOccasion] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'done' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)

  if (item.reviewed || status === 'done') {
    return (
      <p className="rounded-xl border border-musgo/40 bg-musgo/10 px-4 py-3 text-sm text-musgo">
        Obrigado! Sua avaliação de <strong>{item.name}</strong> foi enviada e
        entrará no ar assim que a loja revisar.
      </p>
    )
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (rating < 1) {
      setError('Escolha de 1 a 5 estrelas.')
      return
    }
    setStatus('sending')
    setError(null)
    try {
      const response = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          accessToken: token,
          productId: item.productId,
          rating,
          text: text.trim() || undefined,
          photoUrl: photoUrl.trim() || undefined,
          occasion: occasion || undefined,
        }),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setError(data.error ?? 'Não foi possível enviar sua avaliação.')
        setStatus('error')
        return
      }
      setStatus('done')
    } catch {
      setError('Erro de conexão. Tente novamente.')
      setStatus('error')
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
      <fieldset>
        <legend className="text-sm font-medium text-foreground">
          Sua nota para {item.name}
          {item.variantLabel ? ` (${item.variantLabel})` : ''}
        </legend>
        <div className="mt-2 flex gap-1">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setRating(value)}
              aria-label={`${value} estrela${value > 1 ? 's' : ''}`}
              aria-pressed={rating === value}
              className="rounded p-1 transition-transform hover:scale-110"
            >
              <Star
                className={cn(
                  'size-7',
                  value <= rating
                    ? 'fill-dourado text-dourado'
                    : 'text-muted-foreground',
                )}
              />
            </button>
          ))}
        </div>
      </fieldset>

      <div>
        <Label htmlFor={`occasion-${item.productId}`}>Foi para qual ocasião?</Label>
        <select
          id={`occasion-${item.productId}`}
          value={occasion}
          onChange={(event) => setOccasion(event.target.value)}
          className="mt-1 h-11 w-full rounded-lg border border-border bg-card px-3 text-sm"
        >
          <option value="">Prefiro não dizer</option>
          {occasions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-texto-suave">
          Ajuda quem procura flores pelo mesmo motivo que você.
        </p>
      </div>

      <div>
        <Label htmlFor={`text-${item.productId}`}>Como foi a experiência?</Label>
        <Textarea
          id={`text-${item.productId}`}
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={1000}
          rows={4}
          placeholder="As flores duraram? A entrega foi no horário? Conte o que achou."
          className="mt-1"
        />
      </div>

      <div>
        <Label htmlFor={`photo-${item.productId}`}>Foto do arranjo (opcional)</Label>
        <Input
          id={`photo-${item.productId}`}
          type="url"
          value={photoUrl}
          onChange={(event) => setPhotoUrl(event.target.value)}
          placeholder="https://..."
          className="mt-1"
        />
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <Button type="submit" disabled={status === 'sending'} className="self-start">
        {status === 'sending' ? 'Enviando…' : 'Enviar avaliação'}
      </Button>
    </form>
  )
}
