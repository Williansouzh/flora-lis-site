import { PIX_KEY, PIX_RECEIVER_NAME } from '@/lib/constants'

/**
 * Camada de informação de Pix. Nesta fase NÃO gera payload "copia e cola"
 * oficial (BR Code) nem processa pagamento — apenas expõe os dados de exibição.
 * A interface fica pronta para, no futuro, retornar o BR Code real.
 */
export interface PixInfo {
  key: string
  receiverName: string
}

export function getPixInfo(): PixInfo {
  return {
    key: PIX_KEY,
    receiverName: PIX_RECEIVER_NAME,
  }
}
