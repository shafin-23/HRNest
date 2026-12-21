import { LeaveStatus, LeaveType } from '@prisma/client';
import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { createAuditLog } from '../lib/audit';
import { createNotifications } from '../lib/notify';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { AppError } from '../utils/errors';

const router = Router();
router.use(authenticate);

const applyLeaveSchema = z.object({
  employeeId: z.string().optional(),
  leaveType: z.nativeEnum(LeaveType),
  startDate: z.string().min(8, 'Start date is required'),
  endDate: z.string().min(8, 'End date is required'),
  reason: z.string().trim().optional().nullable(),
});

const updateStatusSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
});

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;
    const statusParam = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : '';
    const now = new Date();
    const startOfMonth = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));

    const employeeFilter =
      req.user!.role === 'EMPLOYEE' && req.user!.employeeId
        ? { employeeId: req.user!.employeeId }
        : {};

    const [pendingCount, approvedThisMonth, rejectedCount, requests] = await Promise.all([
      prisma.leaveRequest.count({
        where: { companyId, ...employeeFilter, status: 'PENDING' },
      }),
      prisma.leaveRequest.count({
        where: {
          companyId,
          ...employeeFilter,
          status: 'APPROVED',
          updatedAt: { gte: startOfMonth },
        },
      }),
      prisma.leaveRequest.count({
        where: { companyId, ...employeeFilter, status: 'REJECTED' },
      }),
      prisma.leaveRequest.findMany({
        where: {
          companyId,
          ...employeeFilter,
          ...(statusParam && Object.values(LeaveStatus).includes(statusParam as LeaveStatus)
            ? { status: statusParam as LeaveStatus }
            : {}),
        },
        include: {
          employee: {
            select: {
              id: true,
              fullName: true,
              roleTitle: true,
              department: { select: { name: true } },
            },
          },
          reviewedBy: { select: { id: true, fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    res.json({
      summary: {
        pending: pendingCount,
        approvedThisMonth,
        rejected: rejectedCount,
      },
      requests,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;
    const data = applyLeaveSchema.parse(req.body);

    const targetEmployeeId =
      req.user!.role === 'EMPLOYEE'
        ? req.user!.employeeId
        : data.employeeId || req.user!.employeeId;

    if (!targetEmployeeId) {
      throw new AppError('Employee selection is required', 400, 'EMPLOYEE_REQUIRED');
    }

    const employee = await prisma.employee.findFirst({
      where: { id: targetEmployeeId, companyId },
    });
    if (!employee) {
      throw new AppError('Employee not found', 404, 'NOT_FOUND');
    }

    const start = new Date(data.startDate);
    const end = new Date(data.endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
      throw new AppError('End date must be on or after start date', 400, 'INVALID_DATE_RANGE');
    }

    const days = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);

    const leaveRequest = await prisma.leaveRequest.create({
      data: {
        companyId,
        employeeId: employee.id,
        leaveType: data.leaveType,
        startDate: start,
        endDate: end,
        days,
        reason: data.reason || null,
        status: 'PENDING',
      },
      include: {
        employee: { select: { id: true, fullName: true, roleTitle: true } },
      },
    });

    await createAuditLog({
      companyId,
      userId: req.user!.id,
      action: 'LEAVE_APPLIED',
      entity: 'leave_request',
      entityId: leaveRequest.id,
      details: { employeeName: employee.fullName, leaveType: data.leaveType, days },
      req,
    });

    res.status(201).json(leaveRequest);
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/:id/status',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const { status } = updateStatusSchema.parse(req.body);

      const id = String(req.params.id);
      const existing = await prisma.leaveRequest.findFirst({
        where: { id, companyId },
        include: { employee: true },
      });
      if (!existing) {
        throw new AppError('Leave request not found', 404, 'NOT_FOUND');
      }

      const updated = await prisma.leaveRequest.update({
        where: { id: existing.id },
        data: {
          status,
          reviewedById: req.user!.id,
          reviewedAt: new Date(),
        },
        include: {
          employee: { select: { id: true, fullName: true, roleTitle: true } },
          reviewedBy: { select: { id: true, fullName: true } },
        },
      });

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (status === 'APPROVED' && existing.startDate <= today && existing.endDate >= today) {
        await prisma.employee.update({
          where: { id: existing.employeeId },
          data: { status: 'ON_LEAVE' },
        });
      }

      await createAuditLog({
        companyId,
        userId: req.user!.id,
        action: status === 'APPROVED' ? 'LEAVE_APPROVED' : 'LEAVE_REJECTED',
        entity: 'leave_request',
        entityId: updated.id,
        details: { employeeName: existing.employee.fullName, status },
        req,
      });

      const targetUserIds = existing.employee.userId ? [existing.employee.userId] : [];
      if (targetUserIds.length > 0) {
        await createNotifications({
          companyId,
          userIds: targetUserIds,
          type: 'LEAVE',
          title: status === 'APPROVED' ? 'Leave Request Approved' : 'Leave Request Rejected',
          message: `Your ${existing.leaveType.toLowerCase()} leave (${existing.days}d) was ${status.toLowerCase()} by ${req.user!.fullName}.`,
          link: '/leave',
        });
      }

      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

export default router;
