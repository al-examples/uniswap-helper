import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { Request, Response } from 'express';
import { L } from '@/utils/logger';

const SENSITIVE_HEADERS = ['authorization', 'cookie', 'set-cookie'];

function sanitizeHeaders(headers: Request['headers']): Record<string, string> {
  const sanitized: Record<string, string> = {};

  for (const key in headers) {
    if (SENSITIVE_HEADERS.includes(key.toLowerCase())) {
      sanitized[key] = '[REDACTED]';
    } else {
      const value = headers[key];
      if (Array.isArray(value)) {
        sanitized[key] = value.join(', ');
      } else if (value) {
        sanitized[key] = value;
      }
    }
  }
  return sanitized;
}

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    switch (context.getType()) {
      case 'http':
        return this.httpInterceptor(context, next);
      case 'rpc':
        return this.eventInterceptor(context, next);
      default:
        return next.handle();
    }
  }

  private eventInterceptor(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    const req = context.switchToRpc();

    L().info({
      type: 'rpc:request',
      payload: req.getData<unknown>(),
    });

    return next.handle().pipe(
      tap(() => {
        L().info({ type: 'rpc:response' });
      }),
    );
  }

  private httpInterceptor(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const now = Date.now();

    L().info({
      type: 'http:request',
      method: req.method,
      url: req.originalUrl,
      headers: sanitizeHeaders(req.headers),
      ip: req.ip,
    });

    return next.handle().pipe(
      tap(bodyResponse => {
        const duration = Date.now() - now;

        L().info({
          type: 'http:response',
          status_code: res.statusCode,
          duration_ms: duration,
          ...(process.env.NODE_ENV !== 'production' && { body: bodyResponse }),
        });
      }),
    );
  }
}
