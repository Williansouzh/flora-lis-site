import {
  baselineCatalog,
  catalogFor,
  setCatalogOverrides,
  translate,
  translateHtml,
} from './catalog';

describe('catálogo de e-mail', () => {
  it('traduz e interpola', () => {
    expect(
      translate('pt-BR', 'otp.subject', { store: 'Flora & Lis' }),
    ).toContain('Flora & Lis');
  });

  it('aplica plural ICU', () => {
    expect(translate('pt-BR', 'stockAlert.intro', { count: 1 })).toBe(
      'O lote abaixo vence nos próximos 3 dias:',
    );
    expect(translate('pt-BR', 'stockAlert.intro', { count: 4 })).toBe(
      'Os lotes abaixo vencem nos próximos 3 dias:',
    );
  });

  /*
   * Fallback em cadeia. Um e-mail com uma frase em português no meio é ruim;
   * um pedido que não confirma porque o template quebrou é pior.
   */
  it('cai no idioma padrão quando falta a tradução', () => {
    // en-US ainda não tem catálogo preenchido.
    expect(translate('en-US', 'orderConfirmation.total')).toBe('Total');
  });

  it('devolve a própria chave quando ela não existe, sem lançar', () => {
    expect(translate('pt-BR', 'nao.existe.em.lugar.nenhum')).toBe(
      'nao.existe.em.lugar.nenhum',
    );
  });

  it('não lança quando faltam parâmetros', () => {
    expect(() => translate('pt-BR', 'otp.subject')).not.toThrow();
  });

  it('catalogFor prende o idioma', () => {
    const t = catalogFor('pt-BR');
    expect(t('orderConfirmation.viewOrder')).toBe('Ver pedido');
  });
});

/*
 * Toda esta suíte existe porque o primeiro corte do catálogo tratava `<b>`
 * como texto. Não é: o formatjs lê a mensagem como RICH TEXT e exige um
 * handler para a tag. Sem ele, `format()` lançava, o catch devolvia a frase
 * crua — e o e-mail de recuperação de senha saiu com `{store}` literal no
 * corpo. Passou por typecheck, lint e pelos testes que existiam na época.
 */
describe('mensagens com ênfase', () => {
  it('interpola mesmo quando a mensagem tem <b>', () => {
    const html = translateHtml('pt-BR', 'passwordReset.intro', {
      store: 'Flora & Lis',
    });
    expect(html).toContain('<strong>Flora &amp; Lis</strong>');
    expect(html).not.toContain('{store}');
  });

  it('escapa o valor interpolado, não a tag da mensagem', () => {
    const html = translateHtml('pt-BR', 'passwordReset.intro', {
      store: '<script>alert(1)</script>',
    });
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>');
    expect(html).toContain('<strong>');
  });

  it('translate() reduz a ênfase a texto simples, sem deixar a chave crua', () => {
    const text = translate('pt-BR', 'orderStatus.intro', {
      name: 'Ana',
      status: 'a caminho',
    });
    expect(text).toBe(
      'Olá, Ana! O status do seu pedido foi atualizado para a caminho.',
    );
    expect(text).not.toContain('{');
  });

  it('t.html devolve a chave escapada quando ela não existe', () => {
    expect(catalogFor('pt-BR').html('nao.existe')).toBe('nao.existe');
  });
});

/*
 * Parâmetro do tipo errado chegando a um `{plural}` é o acidente mais provável
 * aqui — um `count` que veio como string do banco. O formatjs cai no ramo
 * `other` em vez de lançar; o que estes testes fixam é que ele NÃO lança, que
 * é a garantia de que o e-mail sai mesmo quando o dado vem torto.
 */
describe('parâmetro do tipo errado', () => {
  const wrongType = { count: 'muitos' } as unknown as Record<string, string>;

  it('não lança e cai num ramo legível', () => {
    expect(() =>
      translate('pt-BR', 'stockAlert.intro', wrongType),
    ).not.toThrow();
    expect(translate('pt-BR', 'stockAlert.intro', wrongType)).not.toContain(
      '{',
    );
  });

  it('na variante HTML, também não lança', () => {
    expect(() =>
      translateHtml('pt-BR', 'stockAlert.intro', wrongType),
    ).not.toThrow();
  });
});

/*
 * A camada de override é o que permite traduzir um e-mail pelo painel em vez
 * de por deploy. O `afterEach` limpa porque o estado é de MÓDULO: sem ele, um
 * teste vazaria tradução para o seguinte.
 */
describe('traduções publicadas pelo painel', () => {
  afterEach(() => setCatalogOverrides({}));

  it('ganham do arquivo', () => {
    setCatalogOverrides({
      'en-US': { 'orderConfirmation.total': 'Amount due' },
    });
    expect(translate('en-US', 'orderConfirmation.total')).toBe('Amount due');
  });

  it('não afetam os outros idiomas', () => {
    setCatalogOverrides({
      'en-US': { 'orderConfirmation.total': 'Amount due' },
    });
    expect(translate('pt-BR', 'orderConfirmation.total')).toBe('Total');
  });

  /*
   * O cache de mensagens compiladas é keyed pelo texto justamente por isto:
   * publicar duas vezes na mesma chave tem que valer na segunda também.
   */
  it('uma segunda publicação substitui a primeira', () => {
    setCatalogOverrides({
      'en-US': { 'orderConfirmation.total': 'Amount due' },
    });
    expect(translate('en-US', 'orderConfirmation.total')).toBe('Amount due');
    setCatalogOverrides({
      'en-US': { 'orderConfirmation.total': 'Order total' },
    });
    expect(translate('en-US', 'orderConfirmation.total')).toBe('Order total');
  });

  it('voltam ao arquivo quando a tradução é removida', () => {
    setCatalogOverrides({
      'en-US': { 'orderConfirmation.total': 'Amount due' },
    });
    setCatalogOverrides({});
    expect(translate('en-US', 'orderConfirmation.total')).toBe('Total');
  });

  it('valem também na variante com ênfase', () => {
    setCatalogOverrides({
      'en-US': {
        'passwordReset.intro': 'Reset the password for <b>{store}</b>.',
      },
    });
    expect(
      translateHtml('en-US', 'passwordReset.intro', { store: 'Flora' }),
    ).toBe('Reset the password for <strong>Flora</strong>.');
  });

  /* O baseline em arquivo é o que o painel mostra como texto original. */
  it('baselineCatalog ignora o que foi publicado', () => {
    setCatalogOverrides({
      'pt-BR': { 'orderConfirmation.total': 'Publicado' },
    });
    expect(baselineCatalog('pt-BR')['orderConfirmation.total']).toBe('Total');
  });
});
