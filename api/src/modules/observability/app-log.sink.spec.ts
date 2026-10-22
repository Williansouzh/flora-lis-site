import { runWithRequestContext } from 'src/common/request-context';
import { runWithTenant } from 'src/common/tenant-context';
import { tenantStoreFixture } from 'src/common/tenant-context.fixture';
import { appLogSink, toAppLogEntry, type AppLogEntry } from './app-log.sink';

const STACK = 'Error: boom\n    at foo (file.ts:1:1)';

describe('toAppLogEntry', () => {
  it('separa stack e contexto como o ConsoleLogger', () => {
    const entry = toAppLogEntry('error', 'boom', [STACK, 'OrdersService']);
    expect(entry).toEqual(
      expect.objectContaining({ message: 'boom', stack: STACK, context: 'OrdersService' }),
    );
  });

  it('não confunde um stack sozinho com contexto', () => {
    const entry = toAppLogEntry('error', 'boom', [STACK]);
    expect(entry.context).toBe('');
    expect(entry.stack).toBe(STACK);
  });

  it('aceita Error e objeto como mensagem', () => {
    const error = new Error('falhou');
    expect(toAppLogEntry('error', error, ['X'])).toEqual(
      expect.objectContaining({ message: 'falhou', stack: error.stack, context: 'X' }),
    );
    expect(toAppLogEntry('warn', { event: 'slow' }, []).message).toBe('{"event":"slow"}');
  });

  it('grava a loja e o request do contexto atual', () => {
    const entry = runWithTenant(tenantStoreFixture({ slug: 'flora' }), () =>
      runWithRequestContext('req-1', () => toAppLogEntry('warn', 'x', [])),
    );
    expect(entry.tenantSlug).toBe('flora');
    expect(entry.requestId).toBe('req-1');
  });
});

describe('appLogSink', () => {
  afterEach(async () => {
    await appLogSink.detach();
  });

  it('segura as entradas até o writer plugar e não propaga falha de escrita', async () => {
    const written: AppLogEntry[] = [];
    appLogSink.capture(toAppLogEntry('warn', 'antes do banco', []));

    const stderr = jest.spyOn(process.stderr, 'write').mockReturnValue(true);
    appLogSink.attach(() => Promise.reject(new Error('mongo fora')));
    await appLogSink.flush();
    expect(stderr).toHaveBeenCalled();
    stderr.mockRestore();

    appLogSink.attach(async (entries) => written.push(...entries));
    appLogSink.capture(toAppLogEntry('error', 'depois', []));
    await appLogSink.flush();
    expect(written.map((e) => e.message)).toEqual(['depois']);
  });
});
