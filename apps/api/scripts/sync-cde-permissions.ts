import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const codes = [
  'coupon.manage',
  'campaign.manage',
  'affiliate.manage',
  'ticket.manage',
  'audit.read',
  'featureFlag.manage',
  'banner.manage',
  'review.moderate',
  'report.export',
  'timetable.read',
  'timetable.manage',
];

async function main() {
  for (const code of codes) {
    await prisma.permission.upsert({
      where: { code },
      update: {},
      create: { code, description: code },
    });
    const perm = await prisma.permission.findUniqueOrThrow({ where: { code } });
    for (const roleCode of ['SUPER_ADMIN', 'ADMIN'] as const) {
      const role = await prisma.role.findUnique({ where: { code: roleCode } });
      if (!role) continue;
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: { roleId: role.id, permissionId: perm.id },
        },
        update: {},
        create: { roleId: role.id, permissionId: perm.id },
      });
    }
  }
  console.log('CDE permissions synced');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
