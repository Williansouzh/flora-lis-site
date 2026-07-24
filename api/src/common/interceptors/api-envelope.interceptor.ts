import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import {
  applyApiVersionHeaders,
  isV1Request,
  responseMeta,
  type ApiSuccessEnvelope,
} from '../api-contract';

@Injectable()
export class ApiEnvelopeInterceptor<T>
  implements NestInterceptor<T, T | ApiSuccessEnvelope<T | null>>
{
  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<T | ApiSuccessEnvelope<T | null>> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    applyApiVersionHeaders(request, response);

    if (!isV1Request(request)) return next.handle();

    return next.handle().pipe(
      map((data) => {
        // CSV e futuros downloads mantêm seu content-type/stream e informam a
        // versão somente no header.
        if (data instanceof StreamableFile) return data;
        return {
          data: data ?? null,
          meta: responseMeta(),
        };
      }),
    );
  }
}
