import { CalendarEventType } from '@prisma/client';
import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { createAuditLog } from '../lib/audit';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { AppError } from '../utils/errors';

const router = Router();
router.use(authenticate);

const createEventSchema = z.object({
  title: z.string().trim().min(2, 'Event title is required'),
  description: z.string().trim().optional().nullable(),
  eventType: z.nativeEnum(CalendarEventType).default('COMPANY_EVENT'),
  startDate: z.string().min(8),
  endDate: z.string().min(8).optional(),
  location: z.string().trim().optional().nullable(),
});

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;
    const now = new Date();
    const month = Math.min(12, Math.max(1, Number(req.query.month) || now.getMonth() + 1));
    const year = Math.min(2100, Math.max(2020, Number(req.query.year) || now.getFullYear()));

    const monthStart = new Date(Date.UTC(year, month - 1, 1));
    const monthEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59));

    const [events, approvedLeaves, scheduledInterviews] = await Promise.all([
      prisma.calendarEvent.findMany({
        where: {
          companyId,
          startDate: { lte: monthEnd },
          endDate: { gte: monthStart },
        },
        include: { createdBy: { select: { fullName: true } } },
        orderBy: { startDate: 'asc' },
      }),
      prisma.leaveRequest.findMany({
        where: {
          companyId,
          status: 'APPROVED',
          startDate: { lte: monthEnd },
          endDate: { gte: monthStart },
        },
        include: { employee: { select: { fullName: true, roleTitle: true } } },
        orderBy: { startDate: 'asc' },
      }),
      prisma.candidate.findMany({
        where: {
          companyId,
          interviewDate: { gte: monthStart, lte: monthEnd },
        },
        include: { jobPosting: { select: { title: true } } },
        orderBy: { interviewDate: 'asc' },
      }),
    ]);

    const items = [
      ...events.map((e) => ({
        id: e.id,
        source: 'EVENT' as const,
        kind: e.eventType,
        title: e.title,
        description: e.description,
        location: e.location,
        startDate: e.startDate.toISOString().slice(0, 10),
        endDate: e.endDate.toISOString().slice(0, 10),
        deletable: true,
      })),
      ...approvedLeaves.map((l) => ({
        id: `leave-${l.id}`,
        source: 'LEAVE' as const,
        kind: 'LEAVE' as const,
        title: `${l.employee.fullName} — On Leave`,
        description: `${l.leaveType} leave (${l.days}d)`,
        location: l.employee.roleTitle,
        startDate: l.startDate.toISOString().slice(0, 10),
        endDate: l.endDate.toISOString().slice(0, 10),
        deletable: false,
      })),
      ...scheduledInterviews
        .filter((c) => c.interviewDate)
        .map((c) => {
          const d = c.interviewDate!.toISOString().slice(0, 10);
          return {
            id: `interview-${c.id}`,
            source: 'INTERVIEW' as const,
            kind: 'INTERVIEW' as const,
            title: `Interview: ${c.fullName}`,
            description: `Position: ${c.jobPosting.title}`,
            location: 'Recruitment',
            startDate: d,
            endDate: d,
            deletable: false,
          };
        }),
    ].sort((a, b) => a.startDate.localeCompare(b.startDate));

    res.json({
      month,
      year,
      items,
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/events',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const data = createEventSchema.parse(req.body);
      const start = new Date(data.startDate);
      const end = data.endDate ? new Date(data.endDate) : start;

      if (end < start) {
        throw new AppError('End date cannot be before start date', 400, 'INVALID_DATE_RANGE');
      }

      const event = await prisma.calendarEvent.create({
        data: {
          companyId,
          createdById: req.user!.id,
          title: data.title,
          description: data.description || null,
          eventType: data.eventType,
          startDate: start,
          endDate: end,
          location: data.location || null,
        },
      });

      await createAuditLog({
        companyId,
        userId: req.user!.id,
        action: 'CALENDAR_EVENT_CREATED',
        entity: 'calendar_event',
        entityId: event.id,
        details: { title: event.title, eventType: event.eventType },
        req,
      });

      res.status(201).json(event);
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/events/:id',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const id = String(req.params.id);
      const existing = await prisma.calendarEvent.findFirst({ where: { id, companyId } });
      if (!existing) throw new AppError('Calendar event not found', 404, 'NOT_FOUND');

      await prisma.calendarEvent.delete({ where: { id: existing.id } });
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  }
);

export default router;
