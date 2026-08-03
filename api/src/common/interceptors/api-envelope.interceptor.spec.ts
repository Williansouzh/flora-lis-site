import {
  StreamableFile,
  VERSION_NEUTRAL,
  VersioningType,
  type ExecutionContext,
} from '@nestjs/common';
import { firstValueFrom, of } from 'rxjs';
import {
  API_CURRENT_VERSION,
  API_LEGACY_SUNSET,
  applyApiVersionHeaders,
  configureApiRouting,
  errorCodeForStatus,
  isV1Request,
  responseMeta,
} from '../api-contract';
import { runWithRequestContext } from '../request-context';
import { ApiEnvelopeInterceptor } from './api-envelope.interceptor';

type RequestShape = {
  originalUrl: string;
  path: string;
  headers: { authorization?: string };
};

function httpContext(request: RequestShape, setHeader = jest.fn()) {
  const response = { setHeader };
  const context = {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as unknown as ExecutionContext;
  return { context, response, setHeader };
}

function request(
  originalUrl: string,
  options: Partial<Omit<RequestShape, 'originalUrl'>> = {},
): RequestShape {
  return {
    originalUrl,
    path: originalUrl.split('?')[0],
    headers: {},
    ...options,
  };
}

describe('API HTTP contract', () => {
  describe('versioning helpers', () => {
    it('configures the global prefix and the migration-compatible versions', () => {
      const app = {
        setGlobalPrefix: jest.fn(),
        enableVersioning: jest.fn(),
      };

      configureApiRouting(app as never);

      expect(app.setGlobalPrefix).toHaveBeenCalledWith('api');
      expect(app.enableVersioning).toHaveBeenCalledWith({
        type: VersioningType.URI,
        defaultVersion: [API_CURRENT_VERSION, VERSION_NEUTRAL],
      });
    });

    it.each([
      ['/api/v1', true],
      ['/api/v1/orders', true],
      ['/api/v10/orders', false],
      ['/api/orders', false],
    ])('classifies %s as v1=%s', (originalUrl, expected) => {
      expect(isV1Request(request(originalUrl) as never)).toBe(expected);
    });

    it('adds only the current version header to v1 responses', () => {
      const setHeader = jest.fn();

      applyApiVersionHeaders(
        request('/api/v1/orders') as never,
        { setHeader } as never,
      );

      expect(setHeader).toHaveBeenCalledTimes(1);
      expect(setHeader).toHaveBeenCalledWith('X-API-Version', '1');
    });

    it.each([
      ['/api', '</api/v1>; rel="successor-version"'],
      ['/api/orders?status=open', '</api/v1/orders>; rel="successor-version"'],
    ])('marks legacy %s with its successor', (originalUrl, link) => {
      const setHeader = jest.fn();

      applyApiVersionHeaders(
        request(originalUrl) as never,
        { setHeader } as never,
      );

      expect(setHeader.mock.calls).toEqual([
        ['X-API-Version', 'legacy'],
        ['Deprecation', 'true'],
        ['Sunset', API_LEGACY_SUNSET],
        ['Link', link],
      ]);
    });

    it('builds stable response metadata with correlation', () => {
      jest.useFakeTimers().setSystemTime(new Date('2026-08-02T12:00:00.000Z'));

      const meta = runWithRequestContext('request-1', responseMeta);

      expect(meta).toEqual({
        requestId: 'request-1',
        timestamp: '2026-08-02T12:00:00.000Z',
        version: API_CURRENT_VERSION,
      });
      jest.useRealTimers();
    });

    it('omits correlation when there is no request context', () => {
      expect(responseMeta()).not.toHaveProperty('requestId');
    });

    it.each([
      [400, 'VALIDATION_ERROR'],
      [401, 'AUTHENTICATION_REQUIRED'],
      [403, 'FORBIDDEN'],
      [404, 'NOT_FOUND'],
      [409, 'CONFLICT'],
      [413, 'PAYLOAD_TOO_LARGE'],
      [429, 'RATE_LIMITED'],
      [500, 'INTERNAL_ERROR'],
      [503, 'INTERNAL_ERROR'],
      [418, 'HTTP_ERROR'],
    ])('maps HTTP %i to %s', (status, code) => {
      expect(errorCodeForStatus(status)).toBe(code);
    });
  });

  describe('ApiEnvelopeInterceptor', () => {
    const interceptor = new ApiEnvelopeInterceptor();

    it('wraps v1 data and preserves correlation metadata', async () => {
      const { context, setHeader } = httpContext(request('/api/v1/products'));

      const result = await runWithRequestContext('request-2', () =>
        firstValueFrom(interceptor.intercept(context, { handle: () => of({ id: 1 }) })),
      );

      expect(result).toMatchObject({
        data: { id: 1 },
        meta: { requestId: 'request-2', version: '1' },
      });
      expect(setHeader).toHaveBeenCalledWith('X-API-Version', '1');
    });

    it('normalizes undefined v1 results to null', async () => {
      const { context } = httpContext(request('/api/v1/products'));

      const result = await firstValueFrom(
        interceptor.intercept(context, { handle: () => of(undefined) }),
      );

      expect(result).toMatchObject({ data: null, meta: { version: '1' } });
    });

    it('does not wrap file downloads', async () => {
      const { context } = httpContext(request('/api/v1/privacy/export'));
      const file = new StreamableFile(Buffer.from('export'));

      const result = await firstValueFrom(
        interceptor.intercept(context, { handle: () => of(file) }),
      );

      expect(result).toBe(file);
    });

    it('keeps the legacy body and publishes migration headers', async () => {
      const { context, setHeader } = httpContext(request('/api/products'));
      const payload = { id: 1 };

      const result = await firstValueFrom(
        interceptor.intercept(context, { handle: () => of(payload) }),
      );

      expect(result).toBe(payload);
      expect(setHeader).toHaveBeenCalledWith('Deprecation', 'true');
      expect(setHeader).toHaveBeenCalledWith(
        'Link',
        '</api/v1/products>; rel="successor-version"',
      );
    });

    it.each([
      ['authorization header', request('/api/v1/products', { headers: { authorization: 'Bearer token' } })],
      ['authentication route', request('/api/v1/auth/login')],
      ['individual order route', request('/api/v1/orders/507f1f77bcf86cd799439011')],
    ])('prevents caching for %s', async (_label, req) => {
      const { context, setHeader } = httpContext(req);

      await firstValueFrom(
        interceptor.intercept(context, { handle: () => of({ ok: true }) }),
      );

      expect(setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store, private');
      expect(setHeader).toHaveBeenCalledWith('Pragma', 'no-cache');
      expect(setHeader).toHaveBeenCalledWith('Referrer-Policy', 'no-referrer');
    });

    it('does not disable caching for a public catalog response', async () => {
      const { context, setHeader } = httpContext(request('/api/v1/products'));

      await firstValueFrom(
        interceptor.intercept(context, { handle: () => of([]) }),
      );

      expect(setHeader).not.toHaveBeenCalledWith(
        'Cache-Control',
        expect.anything(),
      );
    });
  });
});
