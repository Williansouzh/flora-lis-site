import {
  bouquetPreviewTemplate,
  customOrderRequestTemplate,
  orderConfirmationTemplate,
  orderStatusTemplate,
  otpTemplate,
  passwordResetTemplate,
  stockAlertTemplate,
} from './mail-transactional.templates';
import { catalogFor } from 'src/common/i18n/catalog';
import type { LocaleContext } from 'src/common/i18n/locale-context';
import type { Locale } from 'src/common/i18n/locales';

/** Contexto de teste. O idioma é parâmetro para os casos de tradução. */
function ctx(storeName: string, locale: Locale = 'pt-BR'): LocaleContext {
  return {
    locale,
    currency: 'BRL',
    timeZone: 'America/Sao_Paulo',
    storeName,
    t: catalogFor(locale),
  };
}

describe('transactional mail templates', () => {
  it('escapes OTP identity and code', () => {
    const message = otpTemplate(ctx('Loja'), '<Ana>', '<123>');
    expect(message.subject).toContain('Loja');
    expect(message.html).toContain('&lt;Ana&gt;');
    expect(message.html).toContain('&lt;123&gt;');
  });

  it('renders order items, totals and an encoded access URL', () => {
    const message = orderConfirmationTemplate(ctx('Loja'), {
      customerName: 'Ana & Bia',
      orderId: 'order/a',
      total: 2500,
      items: [{ name: '<Buquê>', quantity: 2, unitPrice: 1250 }],
      accessToken: 'secret&admin=true',
      frontendUrl: 'https://loja.test',
    });
    expect(message.html).toContain('Ana &amp; Bia');
    expect(message.html).toContain('&lt;Buquê&gt;');
    expect(message.html).toMatch(/25,00/);
    expect(message.html).toContain('order%2Fa?token=secret%26admin%3Dtrue');
  });

  it.each([
    ['confirmado', '✅'],
    ['em_preparo', '🌸'],
    ['em_entrega', '🚚'],
    ['entregue', '🎉'],
    ['cancelado', '❌'],
    ['custom', '📦'],
  ])('maps status %s to %s', (status, emoji) => {
    const message = orderStatusTemplate(ctx('Loja'), {
      customerName: '<Ana>',
      orderId: 'o1',
      status,
      statusLabel: '<Pronto>',
      accessToken: 't',
      frontendUrl: 'https://loja.test',
    });
    expect(message.subject.startsWith(emoji)).toBe(true);
    expect(message.html).toContain('&lt;Pronto&gt;');
  });

  it('usa o assunto e a abertura versionados da loja, ainda escapando o texto', () => {
    const confirmation = orderConfirmationTemplate(ctx('Loja'), {
      customerName: 'Ana',
      orderId: 'o1',
      total: 1000,
      items: [{ name: 'Rosas', quantity: 1, unitPrice: 1000 }],
      accessToken: 't',
      frontendUrl: 'https://loja.test',
      subject: 'Seu pedido chegou até nós',
      intro: 'Oi, Ana & Bia <3',
    });
    const status = orderStatusTemplate(ctx('Loja'), {
      customerName: 'Ana',
      orderId: 'o1',
      status: 'entregue',
      statusLabel: 'Entregue',
      accessToken: 't',
      frontendUrl: 'https://loja.test',
      subject: 'Entregamos!',
      intro: 'Chegou <agora>',
    });

    expect(confirmation.subject).toBe('Seu pedido chegou até nós');
    expect(confirmation.html).toContain('Oi, Ana &amp; Bia &lt;3');
    // Texto da loja não substitui a saudação padrão sem passar pelo escape.
    expect(confirmation.html).not.toContain('Recebemos seu pedido');
    expect(status.subject).toBe('Entregamos!');
    expect(status.html).toContain('Chegou &lt;agora&gt;');
    expect(status.html).not.toContain('O status do seu pedido');
  });

  it('renders and escapes stock lots', () => {
    const message = stockAlertTemplate(ctx('Loja'), [
      {
        productName: '<Rosas>',
        quantity: 3,
        expiresAt: new Date('2026-08-05T12:00:00.000Z'),
      },
    ]);
    expect(message.html).toContain('&lt;Rosas&gt;');
    expect(message.html).toContain('3 un.');
  });

  it('validates password reset links and escapes identity', () => {
    const message = passwordResetTemplate(
      ctx('<Loja>'),
      '<Ana>',
      'https://app.test/reset?a=1&b=2',
    );
    expect(message.html).toContain('&lt;Loja&gt;');
    expect(message.html).toContain('&lt;Ana&gt;');
    expect(message.html).toContain('a=1&amp;b=2');
    expect(() =>
      passwordResetTemplate(ctx('Loja'), 'Ana', 'javascript:alert(1)'),
    ).toThrow();
  });

  it('rejects unsafe storefront URLs in order templates', () => {
    expect(() =>
      orderStatusTemplate(ctx('Loja'), {
        customerName: 'Ana',
        orderId: 'o1',
        status: 'ok',
        statusLabel: 'Ok',
        accessToken: 't',
        frontendUrl: 'data:text/html,x',
      }),
    ).toThrow();
  });

  describe('pedido personalizado', () => {
    it('traduz os códigos do configurador e escapa o contato do cliente', () => {
      const message = customOrderRequestTemplate(ctx('Loja'), {
        customerName: 'Ana & Bia',
        customerPhone: '<11> 99999-0000',
        occasion: 'aniversario',
        containerType: 'cesta_vime',
        size: 'medio',
        budgetRange: '100_200',
        desiredDate: new Date('2026-09-10'),
        notes: '<sem lírios>',
      });

      expect(message.subject).toBe('🧺 Novo pedido personalizado — Loja');
      expect(message.html).toContain('Ana &amp; Bia');
      expect(message.html).toContain('&lt;11&gt; 99999-0000');
      expect(message.html).toContain('Aniversário');
      expect(message.html).toContain('Cesta de vime');
      expect(message.html).toContain('Médio');
      expect(message.html).toContain('R$ 100 a R$ 200');
      expect(message.html).toContain('10/09/2026');
      expect(message.html).toContain('&lt;sem lírios&gt;');
      expect(message.html).toContain('Observações');
    });

    it('rotula o que o cliente não informou em vez de deixar vazio', () => {
      const message = customOrderRequestTemplate(ctx('Loja'), {
        customerName: 'Ana',
        customerPhone: '11999990000',
        occasion: null,
        containerType: 'caixa',
        size: 'pequeno',
        budgetRange: null,
        desiredDate: null,
        notes: '',
      });

      expect(message.html).toContain('Não informada'); // ocasião e data
      expect(message.html).toContain('Não informado'); // orçamento
      expect(message.html).not.toContain('Observações');
    });

    it('exibe o código cru quando o valor não tem rótulo conhecido', () => {
      // Protege contra um enum novo na API que ainda não tenha tradução aqui:
      // o e-mail mostra o código em vez de "undefined".
      const message = customOrderRequestTemplate(ctx('Loja'), {
        customerName: 'Ana',
        customerPhone: '11999990000',
        occasion: 'formatura',
        containerType: 'terrario',
        size: 'gigante',
        budgetRange: 'acima_1000',
        desiredDate: null,
        notes: '',
      });

      expect(message.html).toContain('formatura');
      expect(message.html).toContain('terrario');
      expect(message.html).toContain('gigante');
      expect(message.html).toContain('acima_1000');
      expect(message.html).not.toContain('undefined');
    });
  });
  describe('bouquetPreviewTemplate', () => {
    const base = {
      customerName: '<Ana>',
      orderId: 'o1',
      photoUrl: 'https://cdn.example.com/buque.webp',
      storeNote: '<fita> marfim',
      expiresAt: new Date('2026-10-28T17:30:00Z'),
      onTimeout: 'ship' as const,
      approvalUrl: 'https://loja.example.com/meu-pedido/o1?token=t#aprovacao',
    };

    it('mostra a foto, o recado escapado, o link e o prazo de envio', () => {
      const message = bouquetPreviewTemplate(ctx('Loja'), base);
      expect(message.subject).toContain('Loja');
      expect(message.html).toContain('src="https://cdn.example.com/buque.webp"');
      expect(message.html).toContain('&lt;fita&gt; marfim');
      expect(message.html).toContain('&lt;Ana&gt;');
      expect(message.html).toContain('href="https://loja.example.com/meu-pedido/o1?token=t#aprovacao"');
      expect(message.html).toContain('14:30');
    });

    it('sem foto absoluta nem recado, cai só no botão e avisa que a loja segura', () => {
      const ship = bouquetPreviewTemplate(ctx('Loja'), base).html;
      const hold = bouquetPreviewTemplate(ctx('Loja'), {
        ...base,
        photoUrl: '/uploads/buque.webp',
        storeNote: '',
        onTimeout: 'hold',
      }).html;
      expect(hold).not.toContain('<img');
      expect(hold).not.toContain('border-left');
      expect(hold).toContain('href="https://loja.example.com/meu-pedido/o1');
      // O aviso de prazo muda com a política da loja.
      expect(hold.split('14:30')[0]).not.toEqual(ship.split('14:30')[0]);
    });
  });
});
