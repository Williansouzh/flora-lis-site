import { withAdminSession } from '@/lib/api/route-helpers'
import { tenantRepository } from '@/lib/repositories'

/**
 * Consulta o DNS e conclui a verificação de posse. Os erros da API (TXT
 * ausente, valor divergente, DNS indisponível) já vêm com mensagem pronta para
 * o lojista — o wrapper os repassa com o mesmo status.
 */
export const POST = withAdminSession(async () => tenantRepository.verifyDomain())
