import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { ConsentedOrAdultGuard } from '../guards/consented-or-adult.guard';

export const REQUIRES_CONSENT_KEY = 'requiresConsent';
export const ADULT_ONLY_KEY = 'adultOnly';

/** Blocks users in limited mode (minor without parental consent): 403 PARENTAL_CONSENT_REQUIRED. */
export const RequiresConsent = () =>
  applyDecorators(
    SetMetadata(REQUIRES_CONSENT_KEY, true),
    UseGuards(ConsentedOrAdultGuard),
  );

/** Blocks every minor from starting a platform purchase: 403 MINOR_PURCHASE_BLOCKED. */
export const AdultOnly = () =>
  applyDecorators(
    SetMetadata(ADULT_ONLY_KEY, true),
    UseGuards(ConsentedOrAdultGuard),
  );
