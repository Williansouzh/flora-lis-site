import {
  billingButton,
  billingShell,
  escapeHtml,
  formatBRL,
  orderUrl,
  safeHttpUrl,
} from './mail-template.utils';

describe('mail template utilities', () => {
  it('escapes every HTML-sensitive character', () => {
    expect(escapeHtml(`<Ana & "Bia's">`)).toBe('&lt;Ana &amp; &quot;Bia&#39;s&quot;&gt;');
  });

  it.each(['javascript:alert(1)', 'data:text/html,x', 'ftp://example.com/file'])(
    'rejects unsafe email URL %s',
    (url) => expect(() => safeHttpUrl(url)).toThrow('URL de email deve usar HTTP(S).'),
  );

  it('normalizes HTTP URLs and safely constructs an opaque order link', () => {
    expect(safeHttpUrl('https://loja.test/path')).toBe('https://loja.test/path');
    expect(orderUrl('https://loja.test/base', 'pedido/a?', 'tok&admin=true')).toBe(
      'https://loja.test/checkout/sucesso/pedido%2Fa%3F?token=tok%26admin%3Dtrue',
    );
  });

  it('formats cents in BRL', () => {
    expect(formatBRL(12345)).toMatch(/123,45/);
  });

  it('wraps billing content and escapes button URL and label', () => {
    expect(billingShell('<p>Conteúdo</p>')).toContain('<p>Conteúdo</p>');
    const button = billingButton('https://loja.test/pay?a=1&b=2', '<Pagar>');
    expect(button).toContain('a=1&amp;b=2');
    expect(button).toContain('&lt;Pagar&gt;');
    expect(() => billingButton('javascript:alert(1)', 'Pagar')).toThrow();
  });
});
