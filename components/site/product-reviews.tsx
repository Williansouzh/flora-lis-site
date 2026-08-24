'use client'

import { useState } from 'react'
import type { Labels } from '@/lib/i18n/server-labels'
import useSWR from 'swr'
import { SmartImage } from '@/components/ui/smart-image'
import { LoaderCircle, Star } from 'lucide-react'
import type { Review } from '@/types/review'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { formatDate } from '@/lib/utils/format'

const fetcher = (url: string) => fetch(url).then((r) => r.json())

function Stars({
  rating,
  size = 'sm',
}: {
  rating: number
  size?: 'sm' | 'lg'
}) {
  const cls = size === 'lg' ? 'size-6' : 'size-4'
  return (
    <span className="flex gap-0.5" aria-label={`${rating} de 5 estrelas`}>
      {[1, 2, 3, 4, 5].map((s) => (
        <Star
          key={s}
          className={`${cls} ${s <= rating ? 'fill-dourado text-dourado' : 'fill-none text-border'}`}
        />
      ))}
    </span>
  )
}

function StarPicker({
  value,
  onChange,
}: {
  value: number
  onChange: (v: number) => void
}) {
  const [hover, setHover] = useState(0)
  return (
    <span className="flex gap-1">
      {[1, 2, 3, 4, 5].map((s) => (
        <button
          key={s}
          type="button"
          onClick={() => onChange(s)}
          onMouseEnter={() => setHover(s)}
          onMouseLeave={() => setHover(0)}
          aria-label={`${s} estrela${s > 1 ? 's' : ''}`}
        >
          <Star
            className={`size-7 transition-colors ${
              s <= (hover || value)
                ? 'fill-dourado text-dourado'
                : 'fill-none text-border hover:text-dourado'
            }`}
          />
        </button>
      ))}
    </span>
  )
}

export function ProductReviews({
  productId,
  labels,
}: {
  productId: string
  /** Resolvidos no servidor pela página — ver `lib/i18n/server-labels`. */
  labels: Labels<
    | 'title'
    | 'yours'
    | 'rating'
    | 'name'
    | 'namePlaceholder'
    | 'comment'
    | 'commentPlaceholder'
    | 'photoAlt'
  >
}) {
  const { data, mutate } = useSWR<{
    reviews: Review[]
    average: number
    count: number
  }>(`/api/reviews/product/${productId}`, fetcher)
  const reviews = data?.reviews ?? []
  const average = data?.average ?? 0
  const count = data?.count ?? 0

  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [rating, setRating] = useState(0)
  const [text, setText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!rating) {
      setError('Selecione uma nota.')
      return
    }
    if (!name.trim()) {
      setError('Informe seu nome.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId,
          customerName: name.trim(),
          rating,
          text: text.trim(),
        }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? 'Erro ao enviar avaliação.')
      }
      setSubmitted(true)
      setShowForm(false)
      void mutate()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="mt-12 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-heading text-2xl text-foreground">
            {labels.title}
          </h2>
          {count > 0 && (
            <div className="mt-1 flex items-center gap-2">
              <Stars rating={Math.round(average)} />
              <span className="text-sm text-texto-suave">
                {average.toFixed(1)} · {count} avaliação
                {count !== 1 ? 'ões' : ''}
              </span>
            </div>
          )}
        </div>
        {!showForm && !submitted && (
          <Button variant="outline" onClick={() => setShowForm(true)}>
            Avaliar produto
          </Button>
        )}
      </div>

      {submitted && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          Obrigada pela avaliação! Ela será exibida após aprovação.
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-xl border border-border bg-background p-5"
        >
          <h3 className="font-medium text-foreground">{labels.yours}</h3>
          <div>
            <Label>{labels.rating}</Label>
            <div className="mt-1">
              <StarPicker value={rating} onChange={setRating} />
            </div>
          </div>
          <div>
            <Label htmlFor="review-name">{labels.name}</Label>
            <Input
              id="review-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={labels.namePlaceholder}
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="review-text">{labels.comment}</Label>
            <Textarea
              id="review-text"
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={labels.commentPlaceholder}
              maxLength={1000}
              className="mt-1"
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex gap-3">
            <Button type="submit" disabled={submitting}>
              {submitting && <LoaderCircle className="size-4 animate-spin" />}
              Enviar avaliação
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setShowForm(false)}
            >
              Cancelar
            </Button>
          </div>
        </form>
      )}

      {reviews.length === 0 ? (
        <p className="text-sm text-texto-suave">
          Ainda não há avaliações aprovadas para este produto. Seja o primeiro!
        </p>
      ) : (
        <ul className="space-y-4">
          {reviews.map((r) => (
            <li
              key={r.id}
              className="rounded-xl border border-border bg-background p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-foreground">
                    {r.customerName}
                  </p>
                  <Stars rating={r.rating} />
                </div>
                <p className="text-xs text-texto-suave">
                  {formatDate(r.createdAt)}
                </p>
              </div>
              {r.text && (
                <p className="mt-2 text-sm text-foreground">{r.text}</p>
              )}
              {r.photoUrl && (
                <div className="mt-3 overflow-hidden rounded-lg">
                  <SmartImage
                    src={r.photoUrl}
                    alt={labels.photoAlt}
                    width={300}
                    height={200}
                    className="object-cover"
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
