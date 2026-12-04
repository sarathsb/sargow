import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { SystemService } from './system.service';

const LEARNER_ROLES = ['USER', 'PREMIUM_USER'];
// Sign-in (so staff can get in), health checks, money already in flight and the
// legally required deletion page stay up.
const ALWAYS_OPEN =
  /^\/api\/v\d+\/(health|auth|payments\/webhooks|public\/maintenance|public\/account-deletion|feature-flags)(\/|$)/;

/** Global: while maintenance is on, only staff reach the API. Runs after the JWT guard. */
@Injectable()
export class MaintenanceGuard implements CanActivate {
  constructor(private readonly system: SystemService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const { path, user } = context
      .switchToHttp()
      .getRequest<{ path: string; user?: { roles?: string[] } }>();
    if (ALWAYS_OPEN.test(path)) return true;
    // A failed read must not lock everybody out.
    const settings = await this.system.settings().catch(() => null);
    if (!settings?.maintenance.enabled) return true;
    if (user?.roles?.some((r) => !LEARNER_ROLES.includes(r))) return true;
    throw new ServiceUnavailableException({
      code: 'MAINTENANCE',
      message: settings.maintenance.message.en,
    });
  }
}
