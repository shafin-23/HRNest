import { NotificationType } from '@prisma/client';
import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { AppError } from '../utils/errors';

const router = Router();
router.use(authenticate);

const updatePrefsSchema = z.object({
  leaveUpdates: z.boolean().optional(),
  newEmployee: z.boolean().optional(),
  payrollProcessed: z.boolean().optional(),
  announcements: z.boolean().optional(),
  documentExpiry: z.boolean().optional(),
  performanceReviews: z.boolean().optional(),
});

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const typeParam = typeof req.query.type === 'string' ? req.query.type.toUpperCase() : '';
    const unreadOnly = req.query.unreadOnly === 'true';

    const [notifications, unreadCount, preferences] = await Promise.all([
      prisma.notification.findMany({
        where: {
          userId,
          ...(unreadOnly ? { isRead: false } : {}),
          ...(typeParam && Object.values(NotificationType).includes(typeParam as NotificationType)
            ? { type: typeParam as NotificationType }
            : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: 60,
      }),
      prisma.notification.count({ where: { userId, isRead: false } }),
      prisma.notificationPreference.upsert({
        where: { userId },
        update: {},
        create: { userId },
      }),
    ]);

    res.json({
      unreadCount,
      notifications,
      preferences,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/read', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const isRead = typeof req.body?.isRead === 'boolean' ? req.body.isRead : true;

    const existing = await prisma.notification.findFirst({
      where: { id, userId: req.user!.id },
    });
    if (!existing) throw new AppError('Notification not found', 404, 'NOT_FOUND');

    const updated = await prisma.notification.update({
      where: { id: existing.id },
      data: { isRead },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.post('/mark-all-read', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user!.id, isRead: false },
      data: { isRead: true },
    });
    res.json({ message: 'All notifications marked as read' });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.notification.findFirst({
      where: { id, userId: req.user!.id },
    });
    if (!existing) throw new AppError('Notification not found', 404, 'NOT_FOUND');

    await prisma.notification.delete({ where: { id: existing.id } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

router.patch('/preferences', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = updatePrefsSchema.parse(req.body);
    const prefs = await prisma.notificationPreference.upsert({
      where: { userId: req.user!.id },
      update: data,
      create: { userId: req.user!.id, ...data },
    });
    res.json(prefs);
  } catch (err) {
    next(err);
  }
});

export default router;
