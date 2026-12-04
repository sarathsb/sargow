import { ReportStatus } from '@prisma/client';

/** Reports an editor still has to deal with. */
export const OPEN_REPORT = { in: [ReportStatus.OPEN, ReportStatus.IN_REVIEW] };
