import { fiscalFileResponse, fiscalRepository } from '@/lib/repositories/fiscal.repository.api'
import { withPosSession } from '@/lib/api/route-helpers'

/** O operador de caixa também imprime a nota, por isso `withPosSession`. */
export const GET = withPosSession<{ id: string }>(async ({ context }) => {
  const { id } = await context.params
  return fiscalFileResponse(await fiscalRepository.danfe(id), 'inline')
})
