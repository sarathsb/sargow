import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../prisma/prisma.module';
import { canPurchase, isLimited } from '../../modules/family/minor-rules';
import {
  ADULT_ONLY_KEY,
  REQUIRES_CONSENT_KEY,
} from '../decorators/requires-consent.decorator';

@Injectable()
export class ConsentedOrAdultGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    const needsConsent = this.reflector.getAllAndOverride<boolean>(
      REQUIRES_CONSENT_KEY,
      targets,
    );
    const adultOnly = this.reflector.getAllAndOverride<boolean>(
      ADULT_ONLY_KEY,
      targets,
    );
    if (!needsConsent && !adultOnly) return true;

    const request = context
      .switchToHttp()
      .getRequest<{ user?: { id: string } }>();
    if (!request.user)
      throw new UnauthorizedException('Authentication required');

    const row = await this.prisma.user.findUnique({
      where: { id: request.user.id },
      select: {
        parentalConsentAt: true,
        preference: { select: { birthYear: true } },
      },
    });
    if (!row) throw new UnauthorizedException('Authentication required');
    const subject = {
      birthYear: row.preference?.birthYear ?? null,
      parentalConsentAt: row.parentalConsentAt,
    };

    if (adultOnly && !canPurchase(subject)) {
      throw new ForbiddenException({
        code: 'MINOR_PURCHASE_BLOCKED',
        message: 'Purchases are not available for users under 18.',
      });
    }
    if (needsConsent && isLimited(subject)) {
      throw new ForbiddenException({
        code: 'PARENTAL_CONSENT_REQUIRED',
        message: 'A parent must confirm consent before you can use this.',
      });
    }
    return true;
  }
}
