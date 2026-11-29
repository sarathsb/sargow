import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request & { requestId?: string }>();
    const requestId = request.requestId ?? 'unknown';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message = 'Something went wrong. Please try again.';
    let details: unknown;
    let customCode: string | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (typeof body === 'object' && body !== null) {
        const obj = body as Record<string, unknown>;
        message = (obj.message as string) || message;
        code = (obj.error as string) || code;
        details = obj.message;
        if (typeof obj.code === 'string') customCode = obj.code;
        if (Array.isArray(obj.message)) {
          code = 'VALIDATION_ERROR';
          message = 'Invalid request';
          details = obj.message;
        }
      }
      if (status === HttpStatus.UNAUTHORIZED) code = 'UNAUTHORIZED';
      if (status === HttpStatus.FORBIDDEN) code = 'FORBIDDEN';
      if (status === HttpStatus.NOT_FOUND) code = 'NOT_FOUND';
      if (status === HttpStatus.TOO_MANY_REQUESTS) code = 'RATE_LIMITED';
      // Machine-readable codes thrown on purpose (e.g. PARENTAL_CONSENT_REQUIRED) win.
      if (customCode) code = customCode;
    } else if (
      exception instanceof Prisma.PrismaClientKnownRequestError &&
      exception.code === 'P2002'
    ) {
      status = HttpStatus.CONFLICT;
      code = 'CONFLICT';
      message = 'This phone, email or code is already in use.';
    } else {
      this.logger.error({ requestId, err: exception }, 'Unhandled exception');
    }

    response.status(status).json({
      success: false,
      error: {
        code,
        message,
        ...(details !== undefined && Number(status) < 500 ? { details } : {}),
      },
      requestId,
    });
  }
}
