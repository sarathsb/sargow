import { PrismaClient } from '@prisma/client';
import { seedKeralaPscContent } from './seed-content';
import * as bcrypt from 'bcrypt';
import {
  assertSeedAdminFree,
  demoPassword,
  isHostedSeed,
  retirePublishedLogins,
  seedAdminCredentials,
} from './seed-admin';

const prisma = new PrismaClient();

const PERMISSIONS = [
  'content.read',
  'content.create',
  'content.update',
  'content.publish',
  'content.delete',
  'question.read',
  'question.create',
  'question.update',
  'question.review',
  'question.approve',
  'question.publish',
  'question.archive',
  'quiz.create',
  'quiz.publish',
  'quiz.review',
  'user.read',
  'user.suspend',
  'user.roles',
  'user.export',
  'leaderboard.manage',
  'catalogCourse.manage',
  'plan.manage',
  'payment.read',
  'payment.refund',
  'subscription.manage',
  'subscription.read',
  'analytics.read',
  'coupon.manage',
  'campaign.manage',
  'affiliate.manage',
  'ticket.manage',
  'audit.read',
  'featureFlag.manage',
  'settings.manage',
  'session.manage',
  'role.manage',
  'banner.manage',
  'ads.manage',
  'review.moderate',
  'teacher.verify',
  'live.manage',
  'organization.create',
  'organization.read',
  'organization.update',
  'organization.suspend',
  'branch.read',
  'branch.create',
  'branch.update',
  'branch.archive',
  'academicYear.read',
  'academicYear.create',
  'academicYear.update',
  'academicYear.setCurrent',
  'membership.read',
  'membership.invite',
  'membership.update',
  'membership.remove',
  'course.read',
  'course.create',
  'course.update',
  'course.archive',
  'batch.read',
  'batch.create',
  'batch.update',
  'batch.archive',
  'batch.assignTeacher',
  'student.read',
  'student.create',
  'student.update',
  'staff.read',
  'staff.create',
  'staff.update',
  'parent.read',
  'parent.link',
  'parent.unlink',
  'material.read',
  'material.create',
  'material.update',
  'material.publish',
  'assignment.read',
  'assignment.create',
  'assignment.update',
  'assignment.publish',
  'assignment.grade',
  'submission.read',
  'submission.create',
  'assessment.read',
  'assessment.create',
  'assessment.update',
  'assessment.publish',
  'assessment.attempt',
  'assessment.results',
  'attendance.read',
  'attendance.mark',
  'attendance.close',
  'fee.read',
  'fee.manage',
  'fee.assign',
  'fee.discount',
  'fee.pay',
  'fee.collect',
  'fee.report',
  'announcement.read',
  'announcement.create',
  'announcement.publish',
  'notification.send',
  'report.dashboard',
  'report.student',
  'report.batch',
  'report.exam',
  'report.export',
  'timetable.read',
  'timetable.manage',
  'waitlist.read',
  'waitlist.manage',
];

async function main() {
  // Permissions added by this run. Existing roles only gain these, so what staff
  // removed in the console stays removed.
  const known = new Set((await prisma.permission.findMany({ select: { code: true } })).map((p) => p.code));
  const added = new Set(PERMISSIONS.filter((code) => !known.has(code)));
  for (const code of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { code },
      update: {},
      create: { code, description: code },
    });
  }

  const roleDefs: Array<{ code: string; name: string; permissions: string[] }> = [
    {
      code: 'SUPER_ADMIN',
      name: 'Super Admin',
      permissions: PERMISSIONS,
    },
    {
      code: 'ADMIN',
      name: 'Admin',
      permissions: PERMISSIONS,
    },
    {
      code: 'CONTENT_MANAGER',
      name: 'Content Manager',
      permissions: [
        'content.read',
        'content.create',
        'content.update',
        'content.publish',
        'question.read',
        'question.create',
        'question.update',
        'question.review',
        'question.approve',
        'question.publish',
        'question.archive',
        'quiz.create',
        'quiz.publish',
        'quiz.review',
      ],
    },
    {
      code: 'QUESTION_EDITOR',
      name: 'Question Editor',
      permissions: [
        'content.read',
        'content.create',
        'content.update',
        'question.read',
        'question.create',
        'question.update',
        'question.review',
        'quiz.review',
      ],
    },
    {
      code: 'USER',
      name: 'User',
      permissions: [],
    },
    {
      code: 'PREMIUM_USER',
      name: 'Premium User',
      permissions: [],
    },
  ];

  for (const role of roleDefs) {
    const existed = await prisma.role.findUnique({ where: { code: role.code }, select: { id: true } });
    const created = await prisma.role.upsert({
      where: { code: role.code },
      update: { name: role.name },
      create: { code: role.code, name: role.name },
    });

    for (const permCode of role.permissions) {
      if (existed && !added.has(permCode)) continue;
      const permission = await prisma.permission.findUniqueOrThrow({
        where: { code: permCode },
      });
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: created.id,
            permissionId: permission.id,
          },
        },
        update: {},
        create: { roleId: created.id, permissionId: permission.id },
      });
    }
  }

  const flags = [
    'ENABLE_LEADERBOARD',
    'ENABLE_AI_RECOMMENDATIONS',
    'ENABLE_PREMIUM_ANALYTICS',
    'ENABLE_NEW_HOME_SCREEN',
  ];
  for (const key of flags) {
    await prisma.featureFlag.upsert({
      where: { key },
      update: {},
      create: {
        key,
        enabled: key === 'ENABLE_LEADERBOARD' || key === 'ENABLE_NEW_HOME_SCREEN',
        description: key,
      },
    });
  }

  const plans = [
    {
      code: 'monthly_basic',
      name: { en: 'Monthly Basic', ml: 'മാസിക ബേസിക്' },
      description: { en: 'Premium quizzes and materials for 30 days' },
      priceInPaise: 9900,
      durationDays: 30,
      interval: 'month',
      features: { premiumQuizzes: true, premiumMaterials: true, adFree: true },
      sortOrder: 1,
    },
    {
      code: 'quarterly_plus',
      name: { en: 'Quarterly Plus', ml: 'ത്രൈമാസിക പ്ലസ്' },
      description: { en: 'Full premium access for 90 days' },
      priceInPaise: 24900,
      durationDays: 90,
      interval: 'quarter',
      features: {
        premiumQuizzes: true,
        premiumMaterials: true,
        advancedMocks: true,
        analytics: true,
        adFree: true,
      },
      sortOrder: 2,
    },
  ];

  for (const plan of plans) {
    await prisma.subscriptionPlan.upsert({
      where: { code: plan.code },
      // Plans are edited in the admin (Revenue → Plans); re-seeding must not undo that.
      update: {},
      create: plan,
    });
  }

  const category = await prisma.examCategory.upsert({
    where: { slug: 'kerala-psc' },
    update: {},
    create: {
      slug: 'kerala-psc',
      name: { en: 'Kerala PSC', ml: 'കേരള പി.എസ്.സി' },
      description: { en: 'Kerala Public Service Commission exams' },
    },
  });

  const exam = await prisma.exam.upsert({
    where: { slug: 'kerala-psc-ldc' },
    update: { level: 'COMPETITIVE',},
    create: {
      level: 'COMPETITIVE',
      categoryId: category.id,
      slug: 'kerala-psc-ldc',
      code: 'PSC_LDC',
      name: { en: 'LDC', ml: 'എൽ.ഡി.സി' },
      description: { en: 'Lower Division Clerk preparation' },
      status: 'PUBLISHED',
      publishedAt: new Date(),
      localeCodes: ['en', 'ml'],
    },
  });

  const subject = await prisma.subject.upsert({
    where: { examId_slug: { examId: exam.id, slug: 'indian-polity' } },
    update: {},
    create: {
      examId: exam.id,
      slug: 'indian-polity',
      name: { en: 'Indian Polity', ml: 'ഇന്ത്യൻ ഭരണഘടന' },
      status: 'PUBLISHED',
    },
  });

  const topic = await prisma.topic.upsert({
    where: { subjectId_slug: { subjectId: subject.id, slug: 'fundamental-rights' } },
    update: {},
    create: {
      subjectId: subject.id,
      slug: 'fundamental-rights',
      name: { en: 'Fundamental Rights', ml: 'മൗലികാവകാശങ്ങൾ' },
      status: 'PUBLISHED',
    },
  });

  const adminRole = await prisma.role.findUniqueOrThrow({
    where: { code: 'SUPER_ADMIN' },
  });
  const adminLogin = seedAdminCredentials(process.env);
  await assertSeedAdminFree(prisma, process.env, adminLogin.email);
  for (const email of await retirePublishedLogins(prisma, process.env)) {
    console.warn(`Replaced the published demo password of ${email}`);
  }
  const passwordHash = await bcrypt.hash(adminLogin.password, 12);
  const admin = await prisma.user.upsert({
    where: { email: adminLogin.email },
    update: {},
    create: {
      email: adminLogin.email,
      displayName: 'Sargow Admin',
      passwordHash,
      emailVerified: true,
      roles: { create: [{ roleId: adminRole.id }] },
      streak: { create: {} },
      xp: { create: {} },
    },
  });

  const existingQ = await prisma.question.findFirst({
    where: { examId: exam.id, topicId: topic.id },
  });
  if (!existingQ) {
    const question = await prisma.question.create({
      data: {
        examId: exam.id,
        subjectId: subject.id,
        topicId: topic.id,
        type: 'MCQ',
        difficulty: 'EASY',
        status: 'PUBLISHED',
        locale: 'en',
        stem: {
          en: 'Which article of the Indian Constitution deals with Right to Equality?',
        },
        explanation: {
          en: 'Articles 14–18 deal with the Right to Equality.',
        },
        createdById: admin.id,
        publishedAt: new Date(),
        options: {
          create: [
            { key: 'A', text: { en: 'Article 14' }, isCorrect: true, sortOrder: 1 },
            { key: 'B', text: { en: 'Article 19' }, isCorrect: false, sortOrder: 2 },
            { key: 'C', text: { en: 'Article 21' }, isCorrect: false, sortOrder: 3 },
            { key: 'D', text: { en: 'Article 32' }, isCorrect: false, sortOrder: 4 },
          ],
        },
      },
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    await prisma.quiz.create({
      data: {
        examId: exam.id,
        subjectId: subject.id,
        topicId: topic.id,
        slug: `daily-${today.toISOString().slice(0, 10)}`,
        title: { en: 'Daily Quiz', ml: 'ദൈനംദിന ക്വിസ്' },
        quizType: 'DAILY',
        isDaily: true,
        dailyDate: today,
        status: 'PUBLISHED',
        durationSec: 600,
        totalMarks: 1,
        publishedAt: new Date(),
        questions: {
          create: [{ questionId: question.id, sortOrder: 1, marks: 1 }],
        },
      },
    });
  }

  await prisma.blog.upsert({
    where: { slug: 'how-to-prepare-kerala-psc-ldc' },
    update: {},
    create: {
      slug: 'how-to-prepare-kerala-psc-ldc',
      title: { en: 'How to prepare for Kerala PSC LDC', ml: 'കേരള പി.എസ്.സി എൽ.ഡി.സി തയ്യാറെടുപ്പ്' },
      excerpt: { en: 'A practical study plan for beginners.' },
      body: {
        en: 'Start with the syllabus, focus on Polity and Malayalam, and practice daily quizzes.',
      },
      examId: exam.id,
      authorId: admin.id,
      status: 'PUBLISHED',
      publishedAt: new Date(),
      locale: 'en',
    },
  });

  await prisma.studyMaterial.upsert({
    where: { slug: 'fundamental-rights-notes' },
    update: {},
    create: {
      examId: exam.id,
      subjectId: subject.id,
      topicId: topic.id,
      slug: 'fundamental-rights-notes',
      title: { en: 'Fundamental Rights Notes', ml: 'മൗലികാവകാശ കുറിപ്പുകൾ' },
      description: { en: 'Concise notes for PSC aspirants' },
      materialType: 'TEXT',
      kind: 'NOTE',
      status: 'PUBLISHED',
      publishedAt: new Date(),
      versions: {
        create: [
          {
            version: 1,
            body: {
              en: 'Fundamental Rights are covered under Part III of the Constitution.',
            },
            changeNote: 'Initial version',
          },
        ],
      },
    },
  });

  const pscContent = await seedKeralaPscContent(prisma, category.id, admin.id);
  // eslint-disable-next-line no-console
  console.log(`Kerala PSC content: ${pscContent.notes} notes, ${pscContent.questions} new questions`);

  const demoOrg = await prisma.organization.upsert({
    where: { code: 'DEMO-INST' },
    update: {},
    create: {
      name: 'Demo Coaching Institute',
      code: 'DEMO-INST',
      description: 'Seed institute for multi-tenant development',
      contactEmail: 'admin@sargow.local',
      status: 'ACTIVE',
      timezone: 'Asia/Kolkata',
      defaultLanguage: 'en',
    },
  });

  const ownerMembership = await prisma.organizationMembership.upsert({
    where: {
      organizationId_userId: {
        organizationId: demoOrg.id,
        userId: admin.id,
      },
    },
    update: { role: 'OWNER', status: 'ACTIVE' },
    create: {
      organizationId: demoOrg.id,
      userId: admin.id,
      role: 'OWNER',
      status: 'ACTIVE',
    },
  });

  const tenantPermCodes = PERMISSIONS.filter(
    (code) =>
      code.startsWith('organization.') ||
      code.startsWith('branch.') ||
      code.startsWith('academicYear.') ||
      code.startsWith('membership.') ||
      code.startsWith('course.') ||
      code.startsWith('batch.') ||
      code.startsWith('student.') ||
      code.startsWith('staff.') ||
      code.startsWith('parent.') ||
      code.startsWith('material.') ||
      code.startsWith('assignment.') ||
      code.startsWith('submission.') ||
      code.startsWith('assessment.') ||
      code.startsWith('attendance.') ||
      code.startsWith('fee.') ||
      code.startsWith('announcement.') ||
      code.startsWith('notification.') ||
      code.startsWith('report.'),
  );
  for (const code of tenantPermCodes) {
    const permission = await prisma.permission.findUnique({ where: { code } });
    if (!permission) continue;
    await prisma.organizationMembershipPermission.upsert({
      where: {
        membershipId_permissionId: {
          membershipId: ownerMembership.id,
          permissionId: permission.id,
        },
      },
      update: {},
      create: {
        membershipId: ownerMembership.id,
        permissionId: permission.id,
      },
    });
  }

  const branch = await prisma.branch.upsert({
    where: {
      organizationId_code: {
        organizationId: demoOrg.id,
        code: 'KOCHI',
      },
    },
    update: {},
    create: {
      organizationId: demoOrg.id,
      name: 'Kochi Branch',
      code: 'KOCHI',
      address: 'Kochi, Kerala',
      status: 'ACTIVE',
    },
  });

  const year = await prisma.academicYear.upsert({
    where: {
      organizationId_name: {
        organizationId: demoOrg.id,
        name: '2026-2027',
      },
    },
    update: { isCurrent: true, status: 'ACTIVE' },
    create: {
      organizationId: demoOrg.id,
      name: '2026-2027',
      startDate: new Date('2026-06-01'),
      endDate: new Date('2027-05-31'),
      isCurrent: true,
      status: 'ACTIVE',
    },
  });

  const course = await prisma.course.upsert({
    where: {
      organizationId_code: {
        organizationId: demoOrg.id,
        code: 'PSC-DEG',
      },
    },
    update: { examId: exam.id },
    create: {
      organizationId: demoOrg.id,
      examId: exam.id,
      name: 'Kerala PSC Degree Level',
      code: 'PSC-DEG',
      description: 'Demo course for institute academic structure',
      duration: '12 months',
      status: 'ACTIVE',
    },
  });

  const batch = await prisma.batch.upsert({
    where: {
      organizationId_code: {
        organizationId: demoOrg.id,
        code: 'PSC-MORN',
      },
    },
    update: {},
    create: {
      organizationId: demoOrg.id,
      branchId: branch.id,
      academicYearId: year.id,
      courseId: course.id,
      name: 'PSC Morning Batch',
      code: 'PSC-MORN',
      startDate: new Date('2026-06-01'),
      endDate: new Date('2027-05-31'),
      capacity: 40,
      status: 'ACTIVE',
    },
  });

  const teacherUser = await prisma.user.upsert({
    where: { email: 'teacher@sargow.local' },
    update: {},
    create: {
      email: 'teacher@sargow.local',
      displayName: 'Demo Teacher',
      passwordHash: await bcrypt.hash(demoPassword(process.env, 'Teacher@12345'), 10),
      emailVerified: true,
    },
  });

  const teacherMembership = await prisma.organizationMembership.upsert({
    where: {
      organizationId_userId: {
        organizationId: demoOrg.id,
        userId: teacherUser.id,
      },
    },
    update: { role: 'TEACHER', status: 'ACTIVE' },
    create: {
      organizationId: demoOrg.id,
      userId: teacherUser.id,
      role: 'TEACHER',
      status: 'ACTIVE',
    },
  });

  const staff = await prisma.staffProfile.upsert({
    where: {
      organizationId_userId: {
        organizationId: demoOrg.id,
        userId: teacherUser.id,
      },
    },
    update: {
      membershipId: teacherMembership.id,
      designation: 'Teacher',
      branchId: branch.id,
      status: 'ACTIVE',
    },
    create: {
      organizationId: demoOrg.id,
      userId: teacherUser.id,
      membershipId: teacherMembership.id,
      employeeId: 'EMP-001',
      designation: 'Teacher',
      branchId: branch.id,
      joiningDate: new Date('2026-01-01'),
      status: 'ACTIVE',
    },
  });

  await prisma.batchTeacher.upsert({
    where: {
      batchId_staffProfileId: {
        batchId: batch.id,
        staffProfileId: staff.id,
      },
    },
    update: { status: 'ACTIVE' },
    create: {
      organizationId: demoOrg.id,
      batchId: batch.id,
      staffProfileId: staff.id,
      status: 'ACTIVE',
    },
  });

  const studentUser = await prisma.user.upsert({
    where: { email: 'student@sargow.local' },
    update: {},
    create: {
      email: 'student@sargow.local',
      displayName: 'Demo Student',
      passwordHash: await bcrypt.hash(demoPassword(process.env, 'Student@12345'), 10),
      emailVerified: true,
    },
  });

  // Demo parent with a known password, its family link and the student's
  // consent: never when hosted (a seeded login there would be a backdoor).
  if (!isHostedSeed(process.env)) {
    const parentUser = await prisma.user.upsert({
      where: { email: 'parent@sargow.local' },
      update: {},
      create: {
        email: 'parent@sargow.local',
        displayName: 'Demo Parent',
        passwordHash: await bcrypt.hash('Parent@12345', 10),
        emailVerified: true,
      },
    });

    const consentAt = new Date();
    await prisma.familyLink.upsert({
      where: {
        parentUserId_studentUserId: {
          parentUserId: parentUser.id,
          studentUserId: studentUser.id,
        },
      },
      update: {},
      create: {
        parentUserId: parentUser.id,
        studentUserId: studentUser.id,
        relationship: 'parent',
        status: 'ACTIVE',
        source: 'INVITE',
        consentAt,
        consentVersion: '2026-11-draft',
      },
    });
    await prisma.user.update({
      where: { id: studentUser.id },
      data: {
        parentalConsentAt: consentAt,
        parentalConsentByUserId: parentUser.id,
      },
    });
  }

  const studentMembership = await prisma.organizationMembership.upsert({
    where: {
      organizationId_userId: {
        organizationId: demoOrg.id,
        userId: studentUser.id,
      },
    },
    update: { role: 'STUDENT', status: 'ACTIVE' },
    create: {
      organizationId: demoOrg.id,
      userId: studentUser.id,
      role: 'STUDENT',
      status: 'ACTIVE',
    },
  });

  const student = await prisma.studentProfile.upsert({
    where: {
      organizationId_userId: {
        organizationId: demoOrg.id,
        userId: studentUser.id,
      },
    },
    update: {
      membershipId: studentMembership.id,
      branchId: branch.id,
      courseId: course.id,
      academicYearId: year.id,
      status: 'ACTIVE',
    },
    create: {
      organizationId: demoOrg.id,
      userId: studentUser.id,
      membershipId: studentMembership.id,
      studentCode: 'STU-001',
      admissionNumber: 'ADM-2026-001',
      branchId: branch.id,
      courseId: course.id,
      academicYearId: year.id,
      admissionDate: new Date('2026-06-01'),
      status: 'ACTIVE',
    },
  });

  await prisma.batchEnrollment.upsert({
    where: {
      batchId_studentProfileId: {
        batchId: batch.id,
        studentProfileId: student.id,
      },
    },
    update: { status: 'ACTIVE' },
    create: {
      organizationId: demoOrg.id,
      batchId: batch.id,
      studentProfileId: student.id,
      status: 'ACTIVE',
    },
  });

  let note = await prisma.learningMaterial.findFirst({
    where: {
      organizationId: demoOrg.id,
      title: 'PSC Polity Quick Notes',
      deletedAt: null,
    },
  });
  if (!note) {
    note = await prisma.learningMaterial.create({
      data: {
        organizationId: demoOrg.id,
        title: 'PSC Polity Quick Notes',
        description: 'Demo institute note targeted to morning batch',
        subject: 'Polity',
        topic: 'Constitution',
        contentType: 'TEXT',
        bodyText: 'Preamble, Fundamental Rights, and DPSPs overview.',
        staffProfileId: staff.id,
        createdByUserId: teacherUser.id,
        status: 'PUBLISHED',
        publishedAt: new Date(),
        targets: {
          create: [
            {
              organizationId: demoOrg.id,
              scope: 'BATCH',
              batchId: batch.id,
            },
          ],
        },
      },
    });
  }

  const existingAssignment = await prisma.assignment.findFirst({
    where: {
      organizationId: demoOrg.id,
      title: 'Polity Worksheet 1',
      deletedAt: null,
    },
  });
  if (!existingAssignment) {
    await prisma.assignment.create({
      data: {
        organizationId: demoOrg.id,
        batchId: batch.id,
        title: 'Polity Worksheet 1',
        description: 'Short answer worksheet',
        instructions: 'Submit answers as text before the due date.',
        dueAt: new Date('2026-12-31T18:30:00.000Z'),
        maxMarks: 20,
        staffProfileId: staff.id,
        createdByUserId: teacherUser.id,
        status: 'PUBLISHED',
        publishedAt: new Date(),
      },
    });
  }

  // Written homework (FR-ASM-06): a short answer question with a model
  // answer and marking points, set for the morning batch, with the demo
  // student's answer handed in and waiting for the teacher to mark.
  let writtenQuestion = await prisma.question.findFirst({
    where: { topicId: topic.id, type: 'SHORT_ANSWER', deletedAt: null },
  });
  if (!writtenQuestion) {
    writtenQuestion = await prisma.question.create({
      data: {
        examId: exam.id,
        subjectId: subject.id,
        topicId: topic.id,
        type: 'SHORT_ANSWER',
        difficulty: 'MEDIUM',
        status: 'PUBLISHED',
        locale: 'en',
        stem: {
          en: 'Why is the Right to Constitutional Remedies called the heart and soul of the Constitution?',
          ml: 'ഭരണഘടനാപരമായ പരിഹാരങ്ങൾക്കുള്ള അവകാശത്തെ ഭരണഘടനയുടെ ഹൃദയവും ആത്മാവും എന്ന് വിളിക്കുന്നത് എന്തുകൊണ്ട്?',
        },
        explanation: {
          en: 'Dr B. R. Ambedkar used these words in the Constituent Assembly.',
        },
        answerSpec: {
          model: {
            en: 'Article 32 lets a person go straight to the Supreme Court when a fundamental right is violated. The Court can issue writs such as habeas corpus and mandamus. Without this remedy the other rights could not be enforced, which is why Dr Ambedkar called it the heart and soul of the Constitution.',
            ml: 'മൗലികാവകാശം ലംഘിക്കപ്പെട്ടാൽ നേരിട്ട് സുപ്രീം കോടതിയെ സമീപിക്കാൻ ആർട്ടിക്കിൾ 32 അനുവദിക്കുന്നു. ഹേബിയസ് കോർപ്പസ്, മാൻഡമസ് തുടങ്ങിയ റിട്ടുകൾ കോടതിക്ക് പുറപ്പെടുവിക്കാം. ഈ പരിഹാരമില്ലെങ്കിൽ മറ്റ് അവകാശങ്ങൾ നടപ്പാക്കാനാവില്ല; അതുകൊണ്ടാണ് ഡോ. അംബേദ്കർ ഇതിനെ ഭരണഘടനയുടെ ഹൃദയവും ആത്മാവും എന്ന് വിളിച്ചത്.',
          },
          points: [
            { en: 'Names Article 32', ml: 'ആർട്ടിക്കിൾ 32 പരാമർശിക്കുന്നു' },
            {
              en: 'Direct approach to the Supreme Court',
              ml: 'സുപ്രീം കോടതിയെ നേരിട്ട് സമീപിക്കാം',
            },
            {
              en: 'Mentions writs (habeas corpus, mandamus, …)',
              ml: 'റിട്ടുകൾ പരാമർശിക്കുന്നു',
            },
            {
              en: 'Other rights cannot be enforced without it',
              ml: 'ഇതില്ലാതെ മറ്റ് അവകാശങ്ങൾ നടപ്പാക്കാനാവില്ല',
            },
            { en: 'Credits Dr B. R. Ambedkar', ml: 'ഡോ. ബി. ആർ. അംബേദ്കർ' },
          ],
        },
        createdById: teacherUser.id,
        publishedAt: new Date(),
      },
    });
  }

  let writtenHomework = await prisma.assignment.findFirst({
    where: {
      organizationId: demoOrg.id,
      title: 'Fundamental Rights: written answer',
      deletedAt: null,
    },
  });
  if (!writtenHomework) {
    writtenHomework = await prisma.assignment.create({
      data: {
        organizationId: demoOrg.id,
        batchId: batch.id,
        questionId: writtenQuestion.id,
        title: 'Fundamental Rights: written answer',
        description: 'Short written answer, marked against the model answer',
        instructions: 'Write your answer to the question.',
        dueAt: new Date('2027-01-31T18:30:00.000Z'),
        maxMarks: 10,
        staffProfileId: staff.id,
        createdByUserId: teacherUser.id,
        status: 'PUBLISHED',
        publishedAt: new Date(),
      },
    });
  }

  // Created once; a re-seed never overwrites marks the teacher has given.
  await prisma.assignmentSubmission.upsert({
    where: {
      assignmentId_studentProfileId: {
        assignmentId: writtenHomework.id,
        studentProfileId: student.id,
      },
    },
    update: {},
    create: {
      organizationId: demoOrg.id,
      assignmentId: writtenHomework.id,
      studentProfileId: student.id,
      status: 'SUBMITTED',
      textAnswer:
        'Article 32 lets us go directly to the Supreme Court if our fundamental rights are taken away. Without it the other rights would only be on paper.',
      submittedAt: new Date(),
    },
  });

  // Never a written question: those are not quizzable.
  const publishedQuestion = await prisma.question.findFirst({
    where: {
      status: 'PUBLISHED',
      deletedAt: null,
      type: { notIn: ['SHORT_ANSWER', 'LONG_ANSWER'] },
    },
    orderBy: { createdAt: 'asc' },
  });

  let demoAssessment = await prisma.scheduledAssessment.findFirst({
    where: {
      organizationId: demoOrg.id,
      title: 'PSC Morning Batch Test 01',
      deletedAt: null,
    },
  });
  if (!demoAssessment && publishedQuestion) {
    const startsAt = new Date();
    startsAt.setDate(startsAt.getDate() - 1);
    const endsAt = new Date();
    endsAt.setDate(endsAt.getDate() + 30);
    const quizSlug = `inst-demo-psc-morn-${demoOrg.id.slice(0, 8)}`;
    let instituteQuiz = await prisma.quiz.findUnique({ where: { slug: quizSlug } });
    if (!instituteQuiz) {
      instituteQuiz = await prisma.quiz.create({
        data: {
          organizationId: demoOrg.id,
          slug: quizSlug,
          title: { en: 'PSC Morning Batch Test 01' },
          quizType: 'INSTITUTE',
          status: 'PUBLISHED',
          durationSec: 1800,
          totalMarks: 1,
          negativeMark: 0.25,
          publishedAt: new Date(),
          questions: {
            create: [
              {
                questionId: publishedQuestion.id,
                marks: 1,
                sortOrder: 1,
              },
            ],
          },
        },
      });
    }
    demoAssessment = await prisma.scheduledAssessment.create({
      data: {
        organizationId: demoOrg.id,
        batchId: batch.id,
        courseId: course.id,
        quizId: instituteQuiz.id,
        title: 'PSC Morning Batch Test 01',
        description: 'Demo institute scheduled assessment',
        instructions: 'Answer within the time window. Negative marking applies.',
        status: 'SCHEDULED',
        startsAt,
        endsAt,
        durationSec: 1800,
        maxAttempts: 1,
        staffProfileId: staff.id,
        createdByUserId: teacherUser.id,
        publishedAt: new Date(),
      },
    });
  }

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const attendanceSession = await prisma.attendanceSession.upsert({
    where: {
      organizationId_batchId_sessionDate_title: {
        organizationId: demoOrg.id,
        batchId: batch.id,
        sessionDate: today,
        title: 'Regular',
      },
    },
    update: {},
    create: {
      organizationId: demoOrg.id,
      batchId: batch.id,
      sessionDate: today,
      title: 'Regular',
      status: 'OPEN',
      takenByUserId: teacherUser.id,
      takenAt: new Date(),
    },
  });

  await prisma.attendanceRecord.upsert({
    where: {
      sessionId_studentProfileId: {
        sessionId: attendanceSession.id,
        studentProfileId: student.id,
      },
    },
    update: { mark: 'PRESENT' },
    create: {
      organizationId: demoOrg.id,
      sessionId: attendanceSession.id,
      studentProfileId: student.id,
      mark: 'PRESENT',
      markedByUserId: teacherUser.id,
    },
  });

  const feePlan = await prisma.feePlan.upsert({
    where: {
      organizationId_code: {
        organizationId: demoOrg.id,
        code: 'ANNUAL',
      },
    },
    update: {},
    create: {
      organizationId: demoOrg.id,
      code: 'ANNUAL',
      name: 'Annual Tuition',
      description: 'Demo annual fee plan with two installments',
      academicYearId: year.id,
      courseId: course.id,
      batchId: batch.id,
      totalAmountInPaise: 5000000,
      installmentCount: 2,
    },
  });

  let feeAssignment = await prisma.feeAssignment.findUnique({
    where: {
      organizationId_feePlanId_studentProfileId: {
        organizationId: demoOrg.id,
        feePlanId: feePlan.id,
        studentProfileId: student.id,
      },
    },
  });
  if (!feeAssignment) {
    const firstDue = new Date();
    firstDue.setUTCHours(0, 0, 0, 0);
    const secondDue = new Date(firstDue);
    secondDue.setMonth(secondDue.getMonth() + 3);
    feeAssignment = await prisma.feeAssignment.create({
      data: {
        organizationId: demoOrg.id,
        feePlanId: feePlan.id,
        studentProfileId: student.id,
        status: 'PENDING',
        grossAmountInPaise: feePlan.totalAmountInPaise,
        netAmountInPaise: feePlan.totalAmountInPaise,
        assignedByUserId: admin.id,
        installments: {
          create: [
            {
              organizationId: demoOrg.id,
              sequence: 1,
              label: 'Installment 1',
              dueDate: firstDue,
              amountInPaise: 2500000,
              status: 'PENDING',
            },
            {
              organizationId: demoOrg.id,
              sequence: 2,
              label: 'Installment 2',
              dueDate: secondDue,
              amountInPaise: 2500000,
              status: 'PENDING',
            },
          ],
        },
      },
    });
  }

  let announcement = await prisma.announcement.findFirst({
    where: {
      organizationId: demoOrg.id,
      title: 'Welcome to Demo Coaching Institute',
    },
  });
  if (!announcement) {
    announcement = await prisma.announcement.create({
      data: {
        organizationId: demoOrg.id,
        title: 'Welcome to Demo Coaching Institute',
        body: 'Classes, exams, attendance and fees are managed in Sargow.',
        audience: 'ALL_MEMBERS',
        status: 'PUBLISHED',
        publishedAt: new Date(),
        createdByUserId: admin.id,
      },
    });
  }

  // eslint-disable-next-line no-console
  console.log('Seed complete');
  // eslint-disable-next-line no-console
  console.log(`Demo note: ${note.title}`);
  if (demoAssessment) {
    // eslint-disable-next-line no-console
    console.log(`Demo assessment: ${demoAssessment.title}`);
  }
  // Seed credentials are for local/demo databases only — never log them when hosted.
  if (!isHostedSeed(process.env)) {
    // eslint-disable-next-line no-console
    console.log('Admin: admin@sargow.local / Admin@12345');
    // eslint-disable-next-line no-console
    console.log('Teacher: teacher@sargow.local / Teacher@12345');
    // eslint-disable-next-line no-console
    console.log('Student: student@sargow.local / Student@12345');
    console.log('Parent: parent@sargow.local / Parent@12345');
  } else {
    // eslint-disable-next-line no-console
    console.log('Seed users created (credentials not printed in production).');
  }
  // eslint-disable-next-line no-console
  console.log(`Demo institute: ${demoOrg.code} (${demoOrg.id})`);
  // eslint-disable-next-line no-console
  console.log(`Demo fee plan: ${feePlan.code} (${feeAssignment.id})`);
  // eslint-disable-next-line no-console
  console.log(`Demo announcement: ${announcement.title}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
