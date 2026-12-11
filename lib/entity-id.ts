/**
 * Formatos de id que o BFF aceita vindos da API: ObjectId do Mongo (Nest, 24
 * hex) ou UUID (API .NET). Durante a migração por loja (Strangler Fig) os dois
 * convivem: uma loja migrada passa a ter id UUID, mas os arquivos e registros
 * antigos dela continuam com o ObjectId.
 */
export const ENTITY_ID_SOURCE =
  '(?:[a-f\\d]{24}|[a-f\\d]{8}-[a-f\\d]{4}-[a-f\\d]{4}-[a-f\\d]{4}-[a-f\\d]{12})'

export const ENTITY_ID_PATTERN = new RegExp(`^${ENTITY_ID_SOURCE}$`, 'i')

export function isEntityId(value: string): boolean {
  return ENTITY_ID_PATTERN.test(value)
}
