import { invalid } from 'src/common/errors/domain.exception';
import { isSupportedLocale } from 'src/common/i18n/locales';

/**
 * Validação de um override ANTES de gravar — a parte que a API pode fazer
 * SOZINHA, sem conhecer o baseline.
 *
 * As regras que dependem do texto original (a chave existe? os placeholders
 * batem?) rodam no BFF, que tem o catálogo — ver o cabeçalho de
 * `translations.service.ts`. O que fica aqui é o backstop: idioma suportado,
 * tamanho, ICU balanceado e ausência de HTML com atributos.
 *
 * A LEITURA nunca lança — uma falha de tradução não pode derrubar a vitrine —
 * então a escrita é a única hora de pegar uma mensagem quebrada.
 */

/** Tamanho máximo de uma mensagem. Generoso; existe contra abuso, não estilo. */
const MAX_VALUE_LENGTH = 2_000;

export interface OverrideInput {
  locale: string;
  key: string;
  value: string;
}

/** Ver `API_PREFIX` em `translations.service.ts`. */
const API_PREFIX = 'api.';

/**
 * A ÚNICA tag que o catálogo da API sabe formatar.
 *
 * O do frontend aceita qualquer nome: `t.rich()` mapeia a tag para um
 * componente React escolhido por quem chama. O da API não tem esse mecanismo —
 * `translateHtml` conhece `<b>` e mais nada. Uma tag diferente não ganha
 * handler, o formatjs recusa a mensagem inteira, e o e-mail sai com os
 * `{placeholders}` literais no corpo. Já aconteceu uma vez, com `<b>` que
 * ninguém tinha implementado; o painel é o caminho que escapa do gate de CI,
 * então a regra precisa existir dos dois lados.
 */
const API_ALLOWED_TAG = 'b';

/**
 * Nomes dos placeholders de uma mensagem ICU, em profundidade 1.
 *
 * Parser deliberadamente pequeno: só precisamos dos NOMES para comparar dois
 * lados. Um parser ICU completo traria dependência e superfície para o que
 * cabe em vinte linhas.
 */
export function icuPlaceholders(message: string): Set<string> {
  const names = new Set<string>();
  let depth = 0;
  let current = '';

  for (const char of message) {
    if (char === '{') {
      depth += 1;
      if (depth === 1) {
        current = '';
        continue;
      }
    } else if (char === '}') {
      depth -= 1;
      if (depth < 0) throw new Error('chave "}" sem abertura');
      if (depth === 0 && current) {
        names.add(current.split(',')[0].trim());
        current = '';
      }
      continue;
    }
    if (depth === 1) current += char;
  }

  if (depth !== 0) throw new Error('chave "{" não fechada');
  return names;
}

/**
 * Rejeita com `DomainException` — o frontend recebe um código e traduz a
 * explicação para quem está editando, que não lê ICU.
 */
export function validateOverride(input: OverrideInput): void {
  if (!isSupportedLocale(input.locale)) {
    throw invalid('I18N_UNSUPPORTED_LOCALE', 'Idioma não suportado.', {
      locale: input.locale,
    });
  }

  if (!input.key.trim()) {
    throw invalid('I18N_UNKNOWN_KEY', 'Chave vazia.', { key: input.key });
  }

  if (input.value.length > MAX_VALUE_LENGTH) {
    throw invalid('I18N_VALUE_TOO_LONG', 'Mensagem longa demais.', {
      max: MAX_VALUE_LENGTH,
    });
  }

  /*
   * Tag NUA (`<b>`) é marcação de `t.rich`: o nome é mapeado para um
   * componente pelo chamador, nunca interpretado como HTML. HTML de verdade —
   * tag com atributo — só faria sentido via dangerouslySetInnerHTML e traria
   * o risco que ele carrega.
   */
  if (/<[a-zA-Z][a-zA-Z0-9-]*\s+[^>]*>/.test(input.value)) {
    throw invalid(
      'I18N_HTML_NOT_ALLOWED',
      'Não use HTML com atributos na tradução.',
      { key: input.key },
    );
  }

  if (input.key.startsWith(API_PREFIX)) {
    for (const tag of input.value.matchAll(/<([a-zA-Z][a-zA-Z0-9-]*)[^>]*>/g)) {
      if (tag[1] !== API_ALLOWED_TAG) {
        throw invalid(
          'I18N_TAG_NOT_SUPPORTED',
          `Mensagens da API só aceitam <${API_ALLOWED_TAG}>.`,
          { key: input.key, tag: tag[1] },
        );
      }
    }
  }

  try {
    icuPlaceholders(input.value);
  } catch (error) {
    throw invalid('I18N_INVALID_ICU', 'A mensagem tem chaves desbalanceadas.', {
      key: input.key,
      detail: error instanceof Error ? error.message : 'erro de sintaxe',
    });
  }
}
