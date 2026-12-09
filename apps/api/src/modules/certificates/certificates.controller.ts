import { Controller, Get, Header, Param, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import QRCode from 'qrcode';
import { CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { CertificatesService } from './certificates.service';

const esc = (t: string) =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The address a QR points at: PUBLIC_API_URL when set, else the host the request used. */
function verifyUrl(req: Request, code: string) {
  const base =
    process.env.PUBLIC_API_URL?.replace(/\/$/, '') ??
    `${req.protocol}://${req.get('host')}/api/v1`;
  return `${base}/public/certificates/${code}/view`;
}

@ApiTags('certificates')
@Controller()
export class CertificatesController {
  constructor(private readonly certs: CertificatesService) {}

  @ApiBearerAuth()
  @Get('me/certificates')
  async mine(@CurrentUser() user: { id: string }, @Req() req: Request) {
    const rows = await this.certs.list(user.id);
    return rows.map((r) => ({
      ...r,
      verifyUrl: verifyUrl(req, r.code),
      qrUrl: verifyUrl(req, r.code).replace(/view$/, 'qr.png'),
    }));
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('public/certificates/:code')
  verify(@Param('code') code: string) {
    return this.certs.verify(code);
  }

  /** Small page a QR scan lands on. */
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('public/certificates/:code/view')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  async view(@Param('code') code: string, @Res() res: Response) {
    try {
      const c = await this.certs.verify(code);
      const title = (c.title as { en: string }).en;
      const detail = ((c.detail ?? {}) as { en?: string }).en ?? '';
      res.send(
        `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sargow certificate</title>` +
          `<body style="font-family:system-ui;max-width:480px;margin:40px auto;padding:0 16px">` +
          `<h2 style="color:#1255A5">Valid Sargow certificate</h2><h3>${esc(title)}</h3>` +
          `<p>Awarded to <b>${esc(c.holder)}</b> on ${esc(c.issuedAt.slice(0, 10))}.</p><p>${esc(detail)}</p>` +
          `<p style="color:#666;font-size:12px">Code ${esc(c.code)}</p></body>`,
      );
    } catch {
      res
        .status(404)
        .send(
          `<!doctype html><meta charset="utf-8"><title>Sargow certificate</title><body style="font-family:system-ui;max-width:480px;margin:40px auto"><h2>Certificate not found</h2><p>This code is not a Sargow certificate.</p></body>`,
        );
    }
  }

  /** QR image (PNG) for a certificate code. */
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('public/certificates/:code/qr.png')
  async qr(
    @Param('code') code: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.certs.verify(code);
    const png = await QRCode.toBuffer(verifyUrl(req, code.toUpperCase()), {
      margin: 1,
      width: 320,
    });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(png);
  }
}
