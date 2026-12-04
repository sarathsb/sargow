import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpAdapterHost } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Server } from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import { PrismaService } from '../../prisma/prisma.module';

const AUTH_TIMEOUT_MS = 10_000;
const PING_MS = 30_000;
const MAX_PER_USER = 5;
/** A socket lives no longer than this, so a revoked session cannot listen for long. */
const MAX_AGE_MS = 15 * 60_000;

/**
 * Tells open apps that a new notification exists. Messages carry no content: the app
 * reloads over the normal API. The access token is sent as the first message, never in the URL.
 * Sockets are held in this process only, so with several instances or a separate worker
 * the app falls back to loading on open.
 */
@Injectable()
export class RealtimeService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(RealtimeService.name);
  private readonly sockets = new Map<string, Set<WebSocket>>();
  private readonly jwt = new JwtService();
  private server?: WebSocketServer;
  private pinger?: NodeJS.Timeout;

  constructor(
    private readonly adapter: HttpAdapterHost,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  onApplicationBootstrap() {
    // The worker process has no HTTP server.
    const http = this.adapter?.httpAdapter?.getHttpServer() as
      Server | undefined;
    if (!http) return;
    const prefix = this.config.get<string>('API_PREFIX', 'api/v1');
    this.server = new WebSocketServer({
      server: http,
      path: `/${prefix}/realtime`,
      maxPayload: 4096,
    });
    this.server.on('connection', (socket) => this.accept(socket));
    this.pinger = setInterval(() => {
      for (const socket of this.server?.clients ?? []) socket.ping();
    }, PING_MS);
    this.pinger.unref();
  }

  onApplicationShutdown() {
    clearInterval(this.pinger);
    for (const socket of this.server?.clients ?? []) socket.terminate();
    this.server?.close();
  }

  notify(userIds: string[]) {
    const message = JSON.stringify({ type: 'notification' });
    for (const userId of userIds) {
      for (const socket of this.sockets.get(userId) ?? []) {
        if (socket.readyState === WebSocket.OPEN) socket.send(message);
      }
    }
  }

  accept(socket: WebSocket) {
    const unauthenticated = setTimeout(
      () => socket.close(4001, 'auth timeout'),
      AUTH_TIMEOUT_MS,
    );
    socket.on('error', () => socket.terminate());
    socket.once('message', (data) => {
      clearTimeout(unauthenticated);
      void this.authenticate((data as Buffer).toString())
        .then((userId) => {
          if (!userId) return socket.close(4001, 'unauthorized');
          this.add(userId, socket);
        })
        .catch((err: unknown) => {
          this.logger.warn(`Socket sign-in failed: ${String(err)}`);
          socket.close(1011);
        });
    });
    socket.on('close', () => clearTimeout(unauthenticated));
  }

  /** The user id when the token and its session are still good. */
  async authenticate(raw: string): Promise<string | null> {
    let payload: { sub?: string; sid?: string };
    try {
      const { token } = JSON.parse(raw) as { token?: string };
      payload = this.jwt.verify(token ?? '', {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });
    } catch {
      return null;
    }
    if (!payload.sub || !payload.sid) return null;
    const session = await this.prisma.userSession.findFirst({
      where: {
        id: payload.sid,
        userId: payload.sub,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        user: { deletedAt: null, isActive: true, isSuspended: false },
      },
      select: { id: true },
    });
    return session ? payload.sub : null;
  }

  private add(userId: string, socket: WebSocket) {
    if (socket.readyState !== WebSocket.OPEN) return;
    const own = this.sockets.get(userId) ?? new Set<WebSocket>();
    this.sockets.set(userId, own);
    own.add(socket);
    if (own.size > MAX_PER_USER) {
      const [oldest] = own;
      oldest?.close(4002, 'too many');
    }
    const expiry = setTimeout(
      () => socket.close(4003, 'reconnect'),
      MAX_AGE_MS,
    );
    socket.on('close', () => {
      clearTimeout(expiry);
      own.delete(socket);
      if (own.size === 0) this.sockets.delete(userId);
    });
    socket.send(JSON.stringify({ type: 'ready' }));
  }
}
