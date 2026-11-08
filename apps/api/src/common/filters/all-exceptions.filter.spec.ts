import { HttpStatus, type ArgumentsHost } from '@nestjs/common';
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
