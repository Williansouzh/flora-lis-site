export function escapeHtml(value: string): string {
  return value.replace(/[&<>'"]/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;',
  })[character] as string);
}

export function escapeHtmlAttribute(value: string): string {
  return escapeHtml(value);
}

export function safeHttpUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('URL de email deve usar HTTP(S).');
  }
  return url.toString();
}

export function orderUrl(base: string, orderId: string, token: string): string {
  const url = new URL(`/checkout/sucesso/${encodeURIComponent(orderId)}`, safeHttpUrl(base));
  url.searchParams.set('token', token);
  return url.toString();
}

export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function billingShell(inner: string): string {
  return `<div style="font-family:Georgia,serif;max-width:480px;margin:0 auto;padding:32px;background:#f3ede4;border:1px solid #e0d6c7">${inner}</div>`;
}

export function billingButton(url: string, label: string): string {
  return `<div style="text-align:center">
      <a href="${escapeHtmlAttribute(safeHttpUrl(url))}" style="display:inline-block;background:#5c1a2a;color:#f3ede4;text-decoration:none;padding:14px 32px;font-size:14px">${escapeHtml(label)}</a>
    </div>`;
}
