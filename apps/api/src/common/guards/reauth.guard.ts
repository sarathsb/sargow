import {
  applyDecorators,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

/** Separate key, so a re-auth token can never pass as an access token. */
export const reauthSecret = (config: ConfigService) =>
  `${config.getOrThrow<string>('JWT_ACCESS_SECRET')}:reauth`;

@Injectable()
export class ReauthGuard implements CanActivate {
  private readonly jwt = new JwtService({});

  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const { headers, user } = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      user?: { id: string; sessionId?: string };
    }>();
    try {
      const token = this.jwt.verify<{ sub: string; sid: string }>(
        headers['x-reauth-token'] ?? '',
        {
          secret: reauthSecret(this.config),
        },
      );
      if (user && token.sub === user.id && token.sid === user.sessionId)
        return true;
    } catch {
      // fall through
    }
    throw new ForbiddenException({
      code: 'REAUTH_REQUIRED',
      message: 'Enter your password to continue',
    });
  }
}

/** The caller must have re-entered their password in the last 5 minutes. */
export const RequireReauth = () => applyDecorators(UseGuards(ReauthGuard));
