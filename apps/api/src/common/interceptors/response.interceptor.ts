import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, map } from 'rxjs';
import { randomUUID } from 'crypto';

@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<{
      requestId?: string;
      headers: Record<string, string | undefined>;
    }>();
    const requestId =
      req.headers['x-request-id'] ?? req.requestId ?? randomUUID();
    req.requestId = requestId;

    const res = context
      .switchToHttp()
      .getResponse<{ setHeader: (k: string, v: string) => void }>();
    res.setHeader('x-request-id', requestId);

    return next.handle().pipe(
      map((data) => {
        if (
          data &&
          typeof data === 'object' &&
          'success' in (data as Record<string, unknown>)
        ) {
          return { ...(data as object), requestId };
        }
        return {
          success: true,
          data: (data ?? null) as unknown,
          message: 'Success',
          requestId,
        };
      }),
    );
  }
}
