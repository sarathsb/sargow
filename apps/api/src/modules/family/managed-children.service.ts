import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { FamilyLinkSource, FamilyLinkStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { AuditService } from '../audit/audit.service';
import { AuthService, type ClientInfo } from '../auth/auth.service';
import { PrismaService } from '../../prisma/prisma.module';
import {
  MAX_MANAGED_CHILDREN,
  PIN_LOCK_MS,
  PIN_MAX_FAILURES,
  assertChildBirthYear,
  assertValidPin,
  cleanProfileName,
  pinLockedFor,
} from './managed-children';
import { isMinor } from './minor-rules';

const PIN_COST = 10;

type CreateChild = {
  name: string;
  birthYear: number;
  consentVersion: string;
};

/**
 * Managed child profiles (FR-AUTH-06). A profile is a user with no email,
 * phone or password: nobody can sign in as it. The parent enters it from
 * their own session, and leaving it needs the parent PIN, checked here.
 */
@Injectable()
export class ManagedChildrenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly audit: AuditService,
  ) {}

  async create(parentId: string, dto: CreateChild) {
    await this.assertAdult(parentId);
    const name = cleanProfileName(dto.name);
    assertChildBirthYear(dto.birthYear);
    const now = new Date();
    const parent = await this.prisma.user.findUniqueOrThrow({
      where: { id: parentId },
      select: { locale: true },
    });
    const child = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`managed:${parentId}`}))`;
      const count = await tx.user.count({
        where: { managedByUserId: parentId, deletionRequestedAt: null },
      });
      if (count >= MAX_MANAGED_CHILDREN) {
        throw new ConflictException(
          `You can add up to ${MAX_MANAGED_CHILDREN} child profiles`,
        );
      }
      const role = await tx.role.findUnique({ where: { code: 'USER' } });
      const created = await tx.user.create({
        data: {
          displayName: name,
          locale: parent.locale,
          managedByUserId: parentId,
          // The parent consents as part of creating the profile.
          parentalConsentAt: now,
          parentalConsentByUserId: parentId,
          roles: role ? { create: [{ roleId: role.id }] } : undefined,
          streak: { create: {} },
          xp: { create: {} },
          preference: {
            create: { birthYear: dto.birthYear, onboardingCompleted: false },
          },
        },
        select: { id: true, displayName: true },
      });
      await tx.familyLink.create({
        data: {
          parentUserId: parentId,
          studentUserId: created.id,
          status: FamilyLinkStatus.ACTIVE,
          source: FamilyLinkSource.MANAGED,
          relationship: 'PARENT',
          consentAt: now,
          consentVersion: dto.consentVersion,
        },
      });
      return created;
    });
    await this.audit.log({
      actorId: parentId,
      action: 'MANAGED_CHILD_CREATED',
      entityType: 'User',
      entityId: child.id,
    });
    return { id: child.id, name: child.displayName, birthYear: dto.birthYear };
  }

  async list(parentId: string) {
    const rows = await this.prisma.user.findMany({
      where: { managedByUserId: parentId, deletionRequestedAt: null },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        displayName: true,
        preference: { select: { birthYear: true, avatar: true } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      name: r.displayName,
      birthYear: r.preference?.birthYear ?? null,
      avatar: r.preference?.avatar ?? null,
    }));
  }

  /**
   * Removes a profile at once from the parent's view and locks it. The nightly
   * job erases its data (the same path as an account deletion).
   */
  async remove(parentId: string, childId: string) {
    const child = await this.ownChild(parentId, childId);
    await this.prisma.$transaction([
      this.prisma.userSession.deleteMany({ where: { userId: child.id } }),
      this.prisma.deviceToken.deleteMany({ where: { userId: child.id } }),
      this.prisma.familyLink.updateMany({
        where: { studentUserId: child.id, status: FamilyLinkStatus.ACTIVE },
        data: { status: FamilyLinkStatus.REVOKED, revokedAt: new Date() },
      }),
      this.prisma.user.update({
        where: { id: child.id },
        data: {
          isActive: false,
          // An old date: the nightly removal picks it up on its next run.
          deletionRequestedAt: new Date(0),
        },
      }),
    ]);
    await this.audit.log({
      actorId: parentId,
      action: 'MANAGED_CHILD_REMOVED',
      entityType: 'User',
      entityId: child.id,
    });
    return { removed: true };
  }

  async pinStatus(userId: string) {
    const u = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { profilePinHash: true, profilePinLockedUntil: true },
    });
    return {
      set: !!u.profilePinHash,
      lockedMinutes: pinLockedFor(u.profilePinLockedUntil),
    };
  }

  /** First PIN, or a change that needs the current one. */
  async setPin(
    userId: string,
    pin: string,
    proof: { currentPin?: string; password?: string } = {},
  ) {
    await this.assertAdult(userId);
    assertValidPin(pin);
    const u = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { profilePinHash: true, passwordHash: true },
    });
    if (u.profilePinHash) {
      if (proof.password) {
        // A forgotten PIN: the account password proves it is still the parent.
        if (
          !u.passwordHash ||
          !(await bcrypt.compare(proof.password, u.passwordHash))
        ) {
          throw new UnauthorizedException('Password is not correct');
        }
      } else if (proof.currentPin) {
        await this.checkPin(userId, proof.currentPin);
      } else {
        throw new BadRequestException({
          code: 'CURRENT_PIN_REQUIRED',
          message: 'Enter the current PIN, or your password, to change it.',
        });
      }
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        profilePinHash: await bcrypt.hash(pin, PIN_COST),
        profilePinFailed: 0,
        profilePinLockedUntil: null,
      },
    });
    return { set: true };
  }

  /** Parent session out, child session in. The parent PIN must exist first. */
  async enter(
    parentId: string,
    parentSessionId: string,
    childId: string,
    client?: ClientInfo,
  ) {
    await this.assertAdult(parentId);
    const child = await this.ownChild(parentId, childId);
    const parent = await this.prisma.user.findUniqueOrThrow({
      where: { id: parentId },
      select: { profilePinHash: true },
    });
    if (!parent.profilePinHash) {
      throw new ConflictException({
        code: 'PIN_REQUIRED',
        message: 'Set a parent PIN first. It is how you leave a child profile.',
      });
    }
    // One live session per child; the parent's own is replaced on the way back.
    await this.prisma.$transaction([
      this.prisma.userSession.deleteMany({ where: { userId: child.id } }),
      this.prisma.userSession.updateMany({
        where: { id: parentSessionId, userId: parentId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    const tokens = await this.auth.issueProfileSession(child.id, client);
    return {
      ...tokens,
      profile: { id: child.id, name: child.displayName },
    };
  }

  /** From a child session: the parent's PIN returns the parent's own session. */
  async leave(childId: string, pin: string, client?: ClientInfo) {
    const child = await this.prisma.user.findFirst({
      where: { id: childId, managedByUserId: { not: null } },
      select: { managedByUserId: true },
    });
    if (!child?.managedByUserId) {
      throw new ForbiddenException('This is not a child profile');
    }
    const parentId = child.managedByUserId;
    await this.checkPin(parentId, pin);
    await this.prisma.userSession.deleteMany({ where: { userId: childId } });
    return this.auth.issueProfileSession(parentId, client);
  }

  /** Verifies the parent PIN; five wrong ones in a row lock it for 15 minutes. */
  private async checkPin(parentId: string, pin: string) {
    const u = await this.prisma.user.findUniqueOrThrow({
      where: { id: parentId },
      select: {
        profilePinHash: true,
        profilePinFailed: true,
        profilePinLockedUntil: true,
        isActive: true,
      },
    });
    const wait = pinLockedFor(u.profilePinLockedUntil);
    if (wait > 0) {
      throw new ForbiddenException({
        code: 'PIN_LOCKED',
        message: `Too many wrong PINs. Try again in ${wait} minutes.`,
      });
    }
    if (!u.profilePinHash || !u.isActive) {
      throw new UnauthorizedException('Wrong PIN');
    }
    if (await bcrypt.compare(pin, u.profilePinHash)) {
      if (u.profilePinFailed > 0 || u.profilePinLockedUntil) {
        await this.prisma.user.update({
          where: { id: parentId },
          data: { profilePinFailed: 0, profilePinLockedUntil: null },
        });
      }
      return;
    }
    // Atomic count: parallel guesses cannot dodge the limit.
    const failed = await this.prisma.user.update({
      where: { id: parentId },
      data: { profilePinFailed: { increment: 1 } },
      select: { profilePinFailed: true },
    });
    if (failed.profilePinFailed >= PIN_MAX_FAILURES) {
      await this.prisma.user.update({
        where: { id: parentId },
        data: {
          profilePinFailed: 0,
          profilePinLockedUntil: new Date(Date.now() + PIN_LOCK_MS),
        },
      });
    }
    throw new UnauthorizedException('Wrong PIN');
  }

  private async ownChild(parentId: string, childId: string) {
    const child = await this.prisma.user.findFirst({
      where: {
        id: childId,
        managedByUserId: parentId,
        deletionRequestedAt: null,
        isActive: true,
      },
      select: { id: true, displayName: true },
    });
    // Anything that is not this parent's child looks the same: not found.
    if (!child) throw new NotFoundException('Child profile not found');
    return child;
  }

  private async assertAdult(userId: string) {
    const pref = await this.prisma.userPreference.findUnique({
      where: { userId },
      select: { birthYear: true },
    });
    if (isMinor(pref?.birthYear ?? null)) {
      throw new ForbiddenException({
        code: 'PARENT_MUST_BE_ADULT',
        message:
          'Only an adult can run child profiles. Set your birth year and try again.',
      });
    }
  }
}
