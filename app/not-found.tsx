import type { Metadata } from 'next'
import { ErrorPage } from '@/components/site/error/error-page'

export const metadata: Metadata = {
  title: 'Página não encontrada',
}

/** 404 global — rota inexistente ou `notFound()`. */
export default function NotFound() {
  return <ErrorPage type="404" />
}
