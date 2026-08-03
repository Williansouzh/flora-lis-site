import {
  orderConfirmationTemplate,
  orderStatusTemplate,
  otpTemplate,
  passwordResetTemplate,
  stockAlertTemplate,
} from './mail-transactional.templates';

describe('transactional mail templates', () => {
  it('escapes OTP identity and code', () => {
    const message = otpTemplate('Loja', '<Ana>', '<123>');
    expect(message.subject).toContain('Loja');
    expect(message.html).toContain('&lt;Ana&gt;');
    expect(message.html).toContain('&lt;123&gt;');
  });

  it('renders order items, totals and an encoded access URL', () => {
    const message = orderConfirmationTemplate('Loja', {
      customerName: 'Ana & Bia', orderId: 'order/a', total: 2500,
      items: [{ name: '<Buquê>', quantity: 2, unitPrice: 1250 }],
      accessToken: 'secret&admin=true', frontendUrl: 'https://loja.test',
    });
    expect(message.html).toContain('Ana &amp; Bia');
    expect(message.html).toContain('&lt;Buquê&gt;');
    expect(message.html).toMatch(/25,00/);
    expect(message.html).toContain('order%2Fa?token=secret%26admin%3Dtrue');
  });

  it.each([['confirmado', '✅'], ['em_preparo', '🌸'], ['em_entrega', '🚚'], ['entregue', '🎉'], ['cancelado', '❌'], ['custom', '📦']])(
    'maps status %s to %s', (status, emoji) => {
      const message = orderStatusTemplate('Loja', {
        customerName: '<Ana>', orderId: 'o1', status, statusLabel: '<Pronto>', accessToken: 't', frontendUrl: 'https://loja.test',
      });
      expect(message.subject.startsWith(emoji)).toBe(true);
      expect(message.html).toContain('&lt;Pronto&gt;');
    },
  );

  it('renders and escapes stock lots', () => {
    const message = stockAlertTemplate('Loja', [{
      productName: '<Rosas>', quantity: 3, expiresAt: new Date('2026-08-05T12:00:00.000Z'),
    }]);
    expect(message.html).toContain('&lt;Rosas&gt;');
    expect(message.html).toContain('3 un.');
  });

  it('validates password reset links and escapes identity', () => {
    const message = passwordResetTemplate('<Loja>', '<Ana>', 'https://app.test/reset?a=1&b=2');
    expect(message.html).toContain('&lt;Loja&gt;'); expect(message.html).toContain('&lt;Ana&gt;');
    expect(message.html).toContain('a=1&amp;b=2');
    expect(() => passwordResetTemplate('Loja', 'Ana', 'javascript:alert(1)')).toThrow();
  });

  it('rejects unsafe storefront URLs in order templates', () => {
    expect(() => orderStatusTemplate('Loja', {
      customerName: 'Ana', orderId: 'o1', status: 'ok', statusLabel: 'Ok', accessToken: 't', frontendUrl: 'data:text/html,x',
    })).toThrow();
  });
});
