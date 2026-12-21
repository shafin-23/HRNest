import { NotificationType, UserRole } from '@prisma/client';
import { prisma } from './prisma';

type PrefKey =
  | 'leaveUpdates'
  | 'newEmployee'
  | 'payrollProcessed'
  | 'announcements'
  | 'documentExpiry'
  | 'performanceReviews';

const TYPE_TO_PREF: Partial<Record<NotificationType, PrefKey>> = {
  LEAVE: 'leaveUpdates',
  EMPLOYEE: 'newEmployee',
  PAYROLL: 'payrollProcessed',
  ANNOUNCEMENT: 'announcements',
  DOCUMENT: 'documentExpiry',
  PERFORMANCE: 'performanceReviews',
};

interface NotifyUsersInput {
  companyId: string;
  userIds?: string[];
  roles?: UserRole[];
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
}

export async function createNotifications(input: NotifyUsersInput): Promise<void> {
  try {
    const users = await prisma.user.findMany({
      where: {
        companyId: input.companyId,
        ...(input.userIds?.length ? { id: { in: input.userIds } } : {}),
        ...(input.roles?.length ? { role: { in: input.roles } } : {}),
      },
      include: { notificationPreference: true },
    });

    if (users.length === 0) return;

    const prefKey = TYPE_TO_PREF[input.type];
    const eligible = users.filter((u) => {
      if (!prefKey || !u.notificationPreference) return true;
      return u.notificationPreference[prefKey];
    });

    if (eligible.length === 0) return;

    await prisma.notification.createMany({
      data: eligible.map((u) => ({
        companyId: input.companyId,
        userId: u.id,
        type: input.type,
        title: input.title,
        message: input.message,
        link: input.link ?? null,
      })),
    });
  } catch (err) {
    console.error('Failed to dispatch notifications:', err);
  }
}
