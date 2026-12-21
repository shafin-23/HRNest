import { GoalStatus, ReviewStatus } from '@prisma/client';
import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { createAuditLog } from '../lib/audit';
import { createNotifications } from '../lib/notify';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { AppError } from '../utils/errors';

const router = Router();
router.use(authenticate);

const createGoalSchema = z.object({
  employeeId: z.string().min(1),
  title: z.string().trim().min(3, 'Goal title is required'),
  description: z.string().trim().optional().nullable(),
  quarter: z.string().trim().default('Q4 2026'),
  progress: z.coerce.number().int().min(0).max(100).default(0),
  status: z.nativeEnum(GoalStatus).default('IN_PROGRESS'),
  dueDate: z.string().optional().nullable(),
});

const updateGoalSchema = createGoalSchema.partial();

const createReviewSchema = z.object({
  employeeId: z.string().min(1),
  period: z.string().trim().default('Q4 2026'),
  rating: z.coerce.number().int().min(1).max(5),
  strengths: z.string().trim().optional().nullable(),
  improvements: z.string().trim().optional().nullable(),
  comments: z.string().trim().optional().nullable(),
  status: z.nativeEnum(ReviewStatus).default('SUBMITTED'),
});

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;
    const empFilter =
      req.user!.role === 'EMPLOYEE' && req.user!.employeeId
        ? { employeeId: req.user!.employeeId }
        : {};

    const [goals, reviews] = await Promise.all([
      prisma.performanceGoal.findMany({
        where: { companyId, ...empFilter },
        include: {
          employee: {
            select: {
              id: true,
              fullName: true,
              roleTitle: true,
              department: { select: { name: true } },
            },
          },
        },
        orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
      }),
      prisma.performanceReview.findMany({
        where: { companyId, ...empFilter },
        include: {
          employee: {
            select: {
              id: true,
              fullName: true,
              roleTitle: true,
              department: { select: { name: true } },
            },
          },
          reviewer: { select: { fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const avgRating =
      reviews.length > 0
        ? Number((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1))
        : 0;
    const avgGoalProgress =
      goals.length > 0
        ? Math.round(goals.reduce((s, g) => s + g.progress, 0) / goals.length)
        : 0;

    res.json({
      summary: {
        totalGoals: goals.length,
        completedGoals: goals.filter((g) => g.status === 'COMPLETED' || g.progress === 100).length,
        avgGoalProgress,
        totalReviews: reviews.length,
        avgRating,
      },
      goals,
      reviews,
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/goals',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const data = createGoalSchema.parse(req.body);

      const emp = await prisma.employee.findFirst({ where: { id: data.employeeId, companyId } });
      if (!emp) throw new AppError('Employee not found', 404, 'NOT_FOUND');

      const computedStatus: GoalStatus =
        data.progress === 100 ? 'COMPLETED' : data.status;

      const goal = await prisma.performanceGoal.create({
        data: {
          companyId,
          employeeId: data.employeeId,
          title: data.title,
          description: data.description || null,
          quarter: data.quarter,
          progress: data.progress,
          status: computedStatus,
          dueDate: data.dueDate ? new Date(data.dueDate) : null,
        },
        include: {
          employee: { select: { id: true, fullName: true, roleTitle: true } },
        },
      });

      res.status(201).json(goal);
    } catch (err) {
      next(err);
    }
  }
);

router.patch('/goals/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;
    const id = String(req.params.id);
    const data = updateGoalSchema.parse(req.body);

    const existing = await prisma.performanceGoal.findFirst({ where: { id, companyId } });
    if (!existing) throw new AppError('Goal not found', 404, 'NOT_FOUND');

    if (req.user!.role === 'EMPLOYEE' && existing.employeeId !== req.user!.employeeId) {
      throw new AppError('You can only update your own goals', 403, 'FORBIDDEN');
    }

    const nextProgress = data.progress ?? existing.progress;
    const nextStatus =
      data.status ??
      (nextProgress === 100
        ? 'COMPLETED'
        : nextProgress === 0
          ? 'NOT_STARTED'
          : 'IN_PROGRESS');

    const updated = await prisma.performanceGoal.update({
      where: { id: existing.id },
      data: {
        ...(data.title !== undefined && { title: data.title }),
        ...(data.description !== undefined && { description: data.description }),
        ...(data.quarter !== undefined && { quarter: data.quarter }),
        progress: nextProgress,
        status: nextStatus,
        ...(data.dueDate !== undefined && {
          dueDate: data.dueDate ? new Date(data.dueDate) : null,
        }),
      },
      include: {
        employee: { select: { id: true, fullName: true, roleTitle: true } },
      },
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete(
  '/goals/:id',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const id = String(req.params.id);
      const existing = await prisma.performanceGoal.findFirst({ where: { id, companyId } });
      if (!existing) throw new AppError('Goal not found', 404, 'NOT_FOUND');

      await prisma.performanceGoal.delete({ where: { id: existing.id } });
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/reviews',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const data = createReviewSchema.parse(req.body);

      const emp = await prisma.employee.findFirst({ where: { id: data.employeeId, companyId } });
      if (!emp) throw new AppError('Employee not found', 404, 'NOT_FOUND');

      const review = await prisma.performanceReview.create({
        data: {
          companyId,
          employeeId: data.employeeId,
          reviewerId: req.user!.id,
          period: data.period,
          rating: data.rating,
          strengths: data.strengths || null,
          improvements: data.improvements || null,
          comments: data.comments || null,
          status: data.status,
        },
        include: {
          employee: { select: { id: true, fullName: true, roleTitle: true } },
          reviewer: { select: { fullName: true } },
        },
      });

      await createAuditLog({
        companyId,
        userId: req.user!.id,
        action: 'PERFORMANCE_REVIEW_CREATED',
        entity: 'performance_review',
        entityId: review.id,
        details: { employeeName: emp.fullName, period: review.period, rating: review.rating },
        req,
      });

      if (emp.userId) {
        await createNotifications({
          companyId,
          userIds: [emp.userId],
          type: 'PERFORMANCE',
          title: 'New Performance Review Published',
          message: `Your ${review.period} performance review (${review.rating}/5 stars) is ready to view.`,
          link: '/performance',
        });
      }

      res.status(201).json(review);
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/reviews/:id',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const id = String(req.params.id);
      const existing = await prisma.performanceReview.findFirst({ where: { id, companyId } });
      if (!existing) throw new AppError('Review not found', 404, 'NOT_FOUND');

      await prisma.performanceReview.delete({ where: { id: existing.id } });
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  }
);

export default router;
