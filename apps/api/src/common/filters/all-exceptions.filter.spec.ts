import {
  ForbiddenException,
  HttpStatus,
  type ArgumentsHost,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AllExceptionsFilter } from './all-exceptions.filter';

function run(exception: unknown) {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ requestId: 'r1' }),
    }),
  } as unknown as ArgumentsHost;
  new AllExceptionsFilter().catch(exception, host);
  return {
    code: status.mock.calls[0][0] as number,
    body: json.mock.calls[0][0],
  };
}

describe('AllExceptionsFilter', () => {
  it('reports a duplicate value as a conflict, not a server error', () => {
    const { code, body } = run(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    expect(code).toBe(HttpStatus.CONFLICT);
    expect(body.error.code).toBe('CONFLICT');
  });

  it('still hides other database errors', () => {
    const { code, body } = run(
      new Prisma.PrismaClientKnownRequestError('secret detail', {
        code: 'P2003',
        clientVersion: 'test',
      }),
    );
    expect(code).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(JSON.stringify(body)).not.toContain('secret detail');
  });
});

describe('AllExceptionsFilter custom codes', () => {
  it('keeps a code thrown on a 403 instead of the generic FORBIDDEN', () => {
    const { code, body } = run(
      new ForbiddenException({
        code: 'PARENTAL_CONSENT_REQUIRED',
        message: 'x',
      }),
    );
    expect(code).toBe(403);
    expect(body.error.code).toBe('PARENTAL_CONSENT_REQUIRED');
  });

  it('keeps PARENT_MUST_BE_ADULT from family accept/confirm', () => {
    const { code, body } = run(
      new ForbiddenException({ code: 'PARENT_MUST_BE_ADULT', message: 'x' }),
    );
    expect(code).toBe(403);
    expect(body.error.code).toBe('PARENT_MUST_BE_ADULT');
  });

  it('still reports plain 403s as FORBIDDEN', () => {
    expect(run(new ForbiddenException('no')).body.error.code).toBe('FORBIDDEN');
  });
});
