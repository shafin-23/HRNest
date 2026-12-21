import { AnnouncementPriority } from '@prisma/client';
import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { createAuditLog } from '../lib/audit';
import { createNotifications } from '../lib/notify';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { AppError } from '../utils/errors';

const router = Router();
router.use(authenticate);

const createAnnouncementSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters'),
  content: z.string().trim().min(5, 'Content must be at least 5 characters'),
  priority: z.nativeEnum(AnnouncementPriority).default('INFO'),
  pinned: z.boolean().default(false),
});

const updateAnnouncementSchema = createAnnouncementSchema.partial();

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;
    const announcements = await prisma.announcement.findMany({
      where: { companyId },
      include: {
        author: { select: { id: true, fullName: true, role: true } },
      },
      orderBy: [{ pinned: 'desc' }, { createdAt: 'desc' }],
      take: 30,
    });
    res.json({ announcements });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const data = createAnnouncementSchema.parse(req.body);

      const announcement = await prisma.announcement.create({
        data: {
          companyId,
          authorId: req.user!.id,
          title: data.title,
          content: data.content,
          priority: data.priority,
          pinned: data.pinned,
        },
        include: {
          author: { select: { id: true, fullName: true, role: true } },
        },
      });

      await createAuditLog({
        companyId,
        userId: req.user!.id,
        action: 'ANNOUNCEMENT_POSTED',
        entity: 'announcement',
        entityId: announcement.id,
        details: { title: announcement.title, priority: announcement.priority },
        req,
      });

      await createNotifications({
        companyId,
        type: 'ANNOUNCEMENT',
        title: 'New Company Announcement',
        message: announcement.title,
        link: '/',
      });

      res.status(201).json(announcement);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const id = String(req.params.id);
      const data = updateAnnouncementSchema.parse(req.body);

      const existing = await prisma.announcement.findFirst({
        where: { id, companyId },
      });
      if (!existing) {
        throw new AppError('Announcement not found', 404, 'NOT_FOUND');
      }

      const updated = await prisma.announcement.update({
        where: { id: existing.id },
        data: {
          ...(data.title !== undefined && { title: data.title }),
          ...(data.content !== undefined && { content: data.content }),
          ...(data.priority !== undefined && { priority: data.priority }),
          ...(data.pinned !== undefined && { pinned: data.pinned }),
        },
        include: {
          author: { select: { id: true, fullName: true, role: true } },
        },
      });

      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/:id',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const id = String(req.params.id);

      const existing = await prisma.announcement.findFirst({
        where: { id, companyId },
      });
      if (!existing) {
        throw new AppError('Announcement not found', 404, 'NOT_FOUND');
      }

      await prisma.announcement.delete({ where: { id: existing.id } });

      await createAuditLog({
        companyId,
        userId: req.user!.id,
        action: 'ANNOUNCEMENT_DELETED',
        entity: 'announcement',
        entityId: existing.id,
        details: { title: existing.title },
        req,
      });

      res.status(204).send();
    } catch (err) {
      next(err);
    }
  }
);

export default router;
