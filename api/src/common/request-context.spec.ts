import { currentRequestId, resolveRequestId, runWithRequestContext } from './request-context';

describe('request context', () => {
  it('preserva um identificador seguro recebido do proxy', () => {
    expect(resolveRequestId('edge:request-123')).toBe('edge:request-123');
  });

  it('substitui identificadores inseguros ou longos', () => {
    const generated = resolveRequestId('valor com espaço');
    expect(generated).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(resolveRequestId('a'.repeat(101))).not.toBe('a'.repeat(101));
  });

  it('propaga o identificador durante operações assíncronas', async () => {
    await runWithRequestContext('request-async', async () => {
      await Promise.resolve();
      expect(currentRequestId()).toBe('request-async');
    });
    expect(currentRequestId()).toBeUndefined();
  });
});
