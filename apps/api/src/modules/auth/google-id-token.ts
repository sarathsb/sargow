import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createPublicKey, type JsonWebKey } from 'node:crypto';

const jwt = new JwtService();

export type GoogleKey = JsonWebKey & { kid?: string };

/** Checks signature, issuer, audience, expiry and that Google verified the email. */
export function verifyGoogleIdToken(
  token: string,
  keys: GoogleKey[],
  clientIds: string[],
) {
  const failed = () => new UnauthorizedException('Google sign-in failed');
  try {
    const kid = jwt.decode<{ header?: { kid?: string } } | null>(token, {
      complete: true,
    })?.header?.kid;
    const key = keys.find((k) => k.kid === kid);
    if (!key || !clientIds.length) throw failed();
    const claims = jwt.verify<{
      email?: string;
      email_verified?: boolean;
      name?: string;
    }>(token, {
      publicKey: createPublicKey({ key, format: 'jwk' }).export({
        type: 'spki',
        format: 'pem',
      }) as string,
      algorithms: ['RS256'],
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      audience: clientIds as [string, ...string[]],
    });
    if (!claims.email || claims.email_verified !== true) throw failed();
    return { email: claims.email.toLowerCase(), name: claims.name };
  } catch {
    throw failed();
  }
}
