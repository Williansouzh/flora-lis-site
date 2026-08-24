import type { DomainException } from 'src/common/errors/domain.exception';
import { icuPlaceholders, validateOverride } from './translations.validator';

function codeOf(fn: () => void): string {
  try {
    fn();
  } catch (error) {
    return (error as DomainException).code;
  }
  throw new Error('Esperava uma DomainException, mas nada foi lançado.');
}

const VALID = {
  locale: 'en-US',
  key: 'admin.orders.title',
  value: 'Orders',
};

describe('icuPlaceholders', () => {
  it('extrai os nomes em profundidade 1', () => {
    expect([...icuPlaceholders('Olá, {name}')]).toEqual(['name']);
    expect([
      ...icuPlaceholders('{count, plural, one {# item} other {# itens}}'),
    ]).toEqual(['count']);
  });

  /*
   * Só o nível 1 importa: é o contrato com quem chama `t()`. O que está dentro
   * de um `plural` são formas da MESMA variável, não parâmetros novos.
   */
  it('não confunde formas de plural com parâmetros', () => {
    const names = icuPlaceholders(
      '{count, plural, one {# pedido de {customer}} other {# pedidos}}',
    );
    expect([...names]).toEqual(['count']);
  });

  it('rejeita chaves desbalanceadas', () => {
    expect(() => icuPlaceholders('{count, plural, one {# item}')).toThrow();
    expect(() => icuPlaceholders('sobrou }')).toThrow();
  });
});

describe('validateOverride', () => {
  it('aceita uma mensagem válida', () => {
    expect(() => validateOverride(VALID)).not.toThrow();
  });

  it('recusa idioma fora da lista', () => {
    expect(codeOf(() => validateOverride({ ...VALID, locale: 'de-DE' }))).toBe(
      'I18N_UNSUPPORTED_LOCALE',
    );
  });

  it('recusa chave vazia', () => {
    expect(codeOf(() => validateOverride({ ...VALID, key: '  ' }))).toBe(
      'I18N_UNKNOWN_KEY',
    );
  });

  it('recusa ICU desbalanceado', () => {
    expect(
      codeOf(() =>
        validateOverride({
          ...VALID,
          value: '{count, plural, one {# item} other {# itens}',
        }),
      ),
    ).toBe('I18N_INVALID_ICU');
  });

  it('recusa mensagem longa demais', () => {
    expect(
      codeOf(() => validateOverride({ ...VALID, value: 'x'.repeat(2_001) })),
    ).toBe('I18N_VALUE_TOO_LONG');
  });

  /*
   * Tag NUA é marcação de `t.rich` e passa; HTML com atributo não. A diferença
   * importa: o primeiro é mapeado para um componente pelo chamador, o segundo
   * só faria sentido via dangerouslySetInnerHTML.
   */
  it('aceita tag de t.rich mas recusa HTML com atributos', () => {
    expect(() =>
      validateOverride({ ...VALID, value: 'Total: <b>{amount}</b>' }),
    ).not.toThrow();

    expect(
      codeOf(() =>
        validateOverride({
          ...VALID,
          value: 'Veja <a href="http://x">aqui</a>',
        }),
      ),
    ).toBe('I18N_HTML_NOT_ALLOWED');
  });
});

/*
 * O painel é o caminho que NÃO passa pelo gate de CI: quem publica ali grava
 * direto no banco. A regra da tag precisa existir aqui, ou uma mensagem de
 * e-mail publicada com `<i>` sairia com os `{placeholders}` crus no corpo.
 */
describe('tag no catálogo da API', () => {
  const base = { locale: 'en-US', value: '' };

  it('aceita <b>', () => {
    expect(() =>
      validateOverride({
        ...base,
        key: 'api.otp.expiry',
        value: 'Expires in <b>10 min</b>.',
      }),
    ).not.toThrow();
  });

  it('recusa qualquer outra tag', () => {
    expect(() =>
      validateOverride({
        ...base,
        key: 'api.otp.expiry',
        value: 'Expires in <i>10 min</i>.',
      }),
    ).toThrow(/I18N_TAG_NOT_SUPPORTED|<b>/);
  });

  /* No frontend a tag nua vira componente React — lá qualquer nome vale. */
  it('não aplica a regra ao catálogo do frontend', () => {
    expect(() =>
      validateOverride({
        ...base,
        key: 'admin.orders.hint',
        value: 'Veja o <link>pedido</link>.',
      }),
    ).not.toThrow();
  });
});
