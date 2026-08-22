import type ptBR from './messages/pt-BR'
import type { Locale } from './types/i18n'

/**
 * Type-safety das chaves de tradução.
 *
 * O tipo vem do catálogo em ARQUIVO do idioma padrão — é por isso que o
 * baseline não é redundância mesmo com o painel do superadmin no ar. Os
 * overrides do banco são `Partial<Messages>` por construção: só podem preencher
 * chaves que o baseline já declara. O painel amplia o CONTEÚDO, nunca a
 * superfície de chaves, e é isso que mantém `t()` tipado.
 */
declare global {
  interface AppConfig {
    Messages: typeof ptBR
    Locale: Locale
  }
}
