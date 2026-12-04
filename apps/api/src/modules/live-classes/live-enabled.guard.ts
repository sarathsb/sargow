import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export function liveClassesEnabled(config: ConfigService) {
  return config.get<string>('LIVE_CLASSES_ENABLED') !== 'false';
}

/** `LIVE_CLASSES_ENABLED=false`: nothing can be booked or scheduled, reads still work. */
@Injectable()
export class LiveEnabledGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext) {
    const { method } = context.switchToHttp().getRequest<{ method: string }>();
    if (method === 'GET' || liveClassesEnabled(this.config)) return true;
    throw new ServiceUnavailableException('Live classes are not available yet');
  }
}
