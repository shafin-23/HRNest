import { OnboardingCategory, SettlementStatus } from '@prisma/client';
import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { createAuditLog } from '../lib/audit';
import { createNotifications } from '../lib/notify';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { AppError } from '../utils/errors';

const router = Router();
router.use(authenticate);

const initOnboardingSchema = z.object({
  employeeId: z.string().min(1),
  managerName: z.string().trim().optional(),
  equipmentItem: z.string().trim().optional(),
});

const createTaskSchema = z.object({
  employeeId: z.string().min(1),
  title: z.string().trim().min(2),
  category: z.nativeEnum(OnboardingCategory).default('WELCOME'),
  assignedTo: z.string().trim().optional().nullable(),
  equipmentItem: z.string().trim().optional().nullable(),
  dueDate: z.string().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
});

const updateTaskSchema = z.object({
  title: z.string().trim().min(2).optional(),
  category: z.nativeEnum(OnboardingCategory).optional(),
  assignedTo: z.string().trim().optional().nullable(),
  equipmentItem: z.string().trim().optional().nullable(),
  completed: z.boolean().optional(),
  dueDate: z.string().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
});

const createOffboardingSchema = z.object({
  employeeId: z.string().min(1),
  reason: z.string().trim().min(3, 'Reason is required'),
  resignationDate: z.string().min(8),
  lastWorkingDay: z.string().min(8),
  settlementAmount: z.coerce.number().min(0).optional().nullable(),
});

const updateOffboardingSchema = z.object({
  reason: z.string().trim().min(3).optional(),
  lastWorkingDay: z.string().optional(),
  exitInterviewDone: z.boolean().optional(),
  exitInterviewNotes: z.string().trim().optional().nullable(),
  assetsChecklist: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        returned: z.boolean(),
      })
    )
    .optional(),
  settlementStatus: z.nativeEnum(SettlementStatus).optional(),
  settlementAmount: z.coerce.number().min(0).optional().nullable(),
});

// GET /api/lifecycle/onboarding
router.get('/onboarding', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;
    const employeeFilter =
      req.user!.role === 'EMPLOYEE' && req.user!.employeeId
        ? { id: req.user!.employeeId }
        : {};

    const tasks = await prisma.onboardingTask.findMany({
      where: {
        companyId,
        ...(req.user!.role === 'EMPLOYEE' && req.user!.employeeId
          ? { employeeId: req.user!.employeeId }
          : {}),
      },
      include: {
        employee: {
          select: {
            id: true,
            fullName: true,
            employeeCode: true,
            roleTitle: true,
            status: true,
            joinDate: true,
            department: {
              select: {
                id: true,
                name: true,
                head: { select: { fullName: true } },
              },
            },
          },
        },
      },
      orderBy: [{ employeeId: 'asc' }, { createdAt: 'asc' }],
    });

    // Group tasks by employee
    const groupedMap = new Map<
      string,
      {
        employee: (typeof tasks)[number]['employee'];
        tasks: typeof tasks;
        completedCount: number;
        totalCount: number;
        progressPct: number;
      }
    >();

    for (const t of tasks) {
      const existing = groupedMap.get(t.employeeId);
      if (existing) {
        existing.tasks.push(t);
        if (t.completed) existing.completedCount++;
        existing.totalCount++;
      } else {
        groupedMap.set(t.employeeId, {
          employee: t.employee,
          tasks: [t],
          completedCount: t.completed ? 1 : 0,
          totalCount: 1,
          progressPct: 0,
        });
      }
    }

    const plans = Array.from(groupedMap.values()).map((plan) => ({
      ...plan,
      progressPct: plan.totalCount > 0 ? Math.round((plan.completedCount / plan.totalCount) * 100) : 0,
    }));

    const availableEmployees = await prisma.employee.findMany({
      where: { companyId, status: { not: 'INACTIVE' }, ...employeeFilter },
      select: {
        id: true,
        fullName: true,
        employeeCode: true,
        roleTitle: true,
        department: { select: { name: true, head: { select: { fullName: true } } } },
      },
      orderBy: { fullName: 'asc' },
    });

    const totalTasks = tasks.length;
    const completedTasks = tasks.filter((t) => t.completed).length;

    res.json({
      summary: {
        activePlans: plans.length,
        completedPlans: plans.filter((p) => p.progressPct === 100).length,
        totalTasks,
        completedTasks,
        overallProgress: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
      },
      plans,
      availableEmployees,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/lifecycle/onboarding/init
router.post(
  '/onboarding/init',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const data = initOnboardingSchema.parse(req.body);

      const employee = await prisma.employee.findFirst({
        where: { id: data.employeeId, companyId },
        include: { department: { include: { head: { select: { fullName: true } } } } },
      });
      if (!employee) throw new AppError('Employee not found', 404, 'NOT_FOUND');

      const managerLabel =
        data.managerName || employee.department?.head?.fullName || 'Department Manager';
      const deptLabel = employee.department?.name || 'Assigned Team';
      const equipLabel = data.equipmentItem || 'Work Laptop + Office Access Card';

      const now = new Date();
      const dueIn = (days: number) =>
        new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + days));

      await prisma.onboardingTask.createMany({
        data: [
          {
            companyId,
            employeeId: employee.id,
            title: 'Complete HR Welcome Checklist & Company Handbook Orientation',
            category: 'WELCOME',
            assignedTo: req.user!.fullName,
            dueDate: dueIn(2),
          },
          {
            companyId,
            employeeId: employee.id,
            title: 'Submit NID/Passport, CV, Academic Certificates & Signed Contract',
            category: 'DOCUMENT',
            assignedTo: employee.fullName,
            dueDate: dueIn(4),
          },
          {
            companyId,
            employeeId: employee.id,
            title: `Assign Department (${deptLabel}) & Reporting Manager (${managerLabel})`,
            category: 'DEPARTMENT_MANAGER',
            assignedTo: managerLabel,
            dueDate: dueIn(3),
          },
          {
            companyId,
            employeeId: employee.id,
            title: `Provision & Handover Equipment (${equipLabel})`,
            category: 'EQUIPMENT',
            assignedTo: 'IT & Admin',
            equipmentItem: equipLabel,
            dueDate: dueIn(5),
          },
        ],
      });

      await createAuditLog({
        companyId,
        userId: req.user!.id,
        action: 'ONBOARDING_STARTED',
        entity: 'onboarding',
        entityId: employee.id,
        details: { employeeName: employee.fullName },
        req,
      });

      res.status(201).json({ message: `Onboarding checklist created for ${employee.fullName}` });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/lifecycle/onboarding/tasks
router.post(
  '/onboarding/tasks',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const data = createTaskSchema.parse(req.body);

      const emp = await prisma.employee.findFirst({ where: { id: data.employeeId, companyId } });
      if (!emp) throw new AppError('Employee not found', 404, 'NOT_FOUND');

      const task = await prisma.onboardingTask.create({
        data: {
          companyId,
          employeeId: data.employeeId,
          title: data.title,
          category: data.category,
          assignedTo: data.assignedTo || null,
          equipmentItem: data.equipmentItem || null,
          dueDate: data.dueDate ? new Date(data.dueDate) : null,
          notes: data.notes || null,
        },
      });
      res.status(201).json(task);
    } catch (err) {
      next(err);
    }
  }
);

// PATCH /api/lifecycle/onboarding/tasks/:id
router.patch('/onboarding/tasks/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;
    const id = String(req.params.id);
    const data = updateTaskSchema.parse(req.body);

    const existing = await prisma.onboardingTask.findFirst({ where: { id, companyId } });
    if (!existing) throw new AppError('Onboarding task not found', 404, 'NOT_FOUND');

    if (req.user!.role === 'EMPLOYEE' && existing.employeeId !== req.user!.employeeId) {
      throw new AppError('You can only update your own onboarding tasks', 403, 'FORBIDDEN');
    }

    const updated = await prisma.onboardingTask.update({
      where: { id: existing.id },
      data: {
        ...(data.title !== undefined && { title: data.title }),
        ...(data.category !== undefined && { category: data.category }),
        ...(data.assignedTo !== undefined && { assignedTo: data.assignedTo }),
        ...(data.equipmentItem !== undefined && { equipmentItem: data.equipmentItem }),
        ...(data.dueDate !== undefined && { dueDate: data.dueDate ? new Date(data.dueDate) : null }),
        ...(data.notes !== undefined && { notes: data.notes }),
        ...(data.completed !== undefined && {
          completed: data.completed,
          completedAt: data.completed ? new Date() : null,
        }),
      },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/lifecycle/onboarding/tasks/:id
router.delete(
  '/onboarding/tasks/:id',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const id = String(req.params.id);
      const existing = await prisma.onboardingTask.findFirst({ where: { id, companyId } });
      if (!existing) throw new AppError('Onboarding task not found', 404, 'NOT_FOUND');

      await prisma.onboardingTask.delete({ where: { id: existing.id } });
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/lifecycle/offboarding
router.get('/offboarding', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;
    const cases = await prisma.offboardingCase.findMany({
      where: {
        companyId,
        ...(req.user!.role === 'EMPLOYEE' && req.user!.employeeId
          ? { employeeId: req.user!.employeeId }
          : {}),
      },
      include: {
        employee: {
          select: {
            id: true,
            fullName: true,
            employeeCode: true,
            roleTitle: true,
            email: true,
            status: true,
            department: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const mapped = cases.map((c) => ({
      ...c,
      settlementAmount: c.settlementAmount ? Number(c.settlementAmount) : null,
    }));

    res.json({
      summary: {
        totalCases: mapped.length,
        inProgress: mapped.filter((c) => !c.accountDeactivated).length,
        settled: mapped.filter((c) => c.settlementStatus === 'SETTLED').length,
        deactivated: mapped.filter((c) => c.accountDeactivated).length,
      },
      cases: mapped,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/lifecycle/offboarding
router.post('/offboarding', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;
    const data = createOffboardingSchema.parse(req.body);

    const targetEmployeeId =
      req.user!.role === 'EMPLOYEE' ? req.user!.employeeId || data.employeeId : data.employeeId;

    const employee = await prisma.employee.findFirst({
      where: { id: targetEmployeeId, companyId },
    });
    if (!employee) throw new AppError('Employee not found', 404, 'NOT_FOUND');

    const existing = await prisma.offboardingCase.findUnique({
      where: { employeeId: employee.id },
    });
    if (existing) {
      throw new AppError('An offboarding case already exists for this employee', 409, 'CONFLICT');
    }

    const created = await prisma.offboardingCase.create({
      data: {
        companyId,
        employeeId: employee.id,
        reason: data.reason,
        resignationDate: new Date(data.resignationDate),
        lastWorkingDay: new Date(data.lastWorkingDay),
        settlementAmount: data.settlementAmount ?? null,
        assetsChecklist: [
          { id: 'laptop', label: 'Company Laptop & Charger', returned: false },
          { id: 'badge', label: 'Office ID & Access Card', returned: false },
          { id: 'keys', label: 'Desk / Office Keys & Hardware', returned: false },
          { id: 'access', label: 'Revoke Email, Git & Workspace Access', returned: false },
        ],
      },
      include: {
        employee: { select: { id: true, fullName: true, roleTitle: true, employeeCode: true } },
      },
    });

    await createAuditLog({
      companyId,
      userId: req.user!.id,
      action: 'OFFBOARDING_INITIATED',
      entity: 'offboarding',
      entityId: created.id,
      details: { employeeName: employee.fullName, lastWorkingDay: data.lastWorkingDay },
      req,
    });

    await createNotifications({
      companyId,
      roles: ['ADMIN', 'HR_MANAGER'],
      type: 'LIFECYCLE',
      title: 'Resignation / Offboarding Initiated',
      message: `Offboarding case opened for ${employee.fullName} (Last day: ${data.lastWorkingDay}).`,
      link: '/lifecycle?tab=offboarding',
    });

    res.status(201).json({
      ...created,
      settlementAmount: created.settlementAmount ? Number(created.settlementAmount) : null,
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/lifecycle/offboarding/:id
router.patch(
  '/offboarding/:id',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const id = String(req.params.id);
      const data = updateOffboardingSchema.parse(req.body);

      const existing = await prisma.offboardingCase.findFirst({ where: { id, companyId } });
      if (!existing) throw new AppError('Offboarding case not found', 404, 'NOT_FOUND');

      const updated = await prisma.offboardingCase.update({
        where: { id: existing.id },
        data: {
          ...(data.reason !== undefined && { reason: data.reason }),
          ...(data.lastWorkingDay !== undefined && { lastWorkingDay: new Date(data.lastWorkingDay) }),
          ...(data.exitInterviewDone !== undefined && { exitInterviewDone: data.exitInterviewDone }),
          ...(data.exitInterviewNotes !== undefined && { exitInterviewNotes: data.exitInterviewNotes }),
          ...(data.assetsChecklist !== undefined && { assetsChecklist: data.assetsChecklist }),
          ...(data.settlementStatus !== undefined && { settlementStatus: data.settlementStatus }),
          ...(data.settlementAmount !== undefined && { settlementAmount: data.settlementAmount }),
        },
        include: {
          employee: {
            select: {
              id: true,
              fullName: true,
              employeeCode: true,
              roleTitle: true,
              status: true,
              department: { select: { name: true } },
            },
          },
        },
      });

      res.json({
        ...updated,
        settlementAmount: updated.settlementAmount ? Number(updated.settlementAmount) : null,
      });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/lifecycle/offboarding/:id/deactivate
router.post(
  '/offboarding/:id/deactivate',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const id = String(req.params.id);

      const existing = await prisma.offboardingCase.findFirst({
        where: { id, companyId },
        include: { employee: true },
      });
      if (!existing) throw new AppError('Offboarding case not found', 404, 'NOT_FOUND');

      const now = new Date();
      const [updatedCase] = await prisma.$transaction([
        prisma.offboardingCase.update({
          where: { id: existing.id },
          data: {
            accountDeactivated: true,
            deactivatedAt: now,
          },
        }),
        prisma.employee.update({
          where: { id: existing.employeeId },
          data: { status: 'INACTIVE' },
        }),
      ]);

      await createAuditLog({
        companyId,
        userId: req.user!.id,
        action: 'EMPLOYEE_DEACTIVATED',
        entity: 'offboarding',
        entityId: existing.id,
        details: { employeeName: existing.employee.fullName },
        req,
      });

      res.json({
        ...updatedCase,
        settlementAmount: updatedCase.settlementAmount ? Number(updatedCase.settlementAmount) : null,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
