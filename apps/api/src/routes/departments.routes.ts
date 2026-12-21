import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { createAuditLog } from '../lib/audit';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { AppError } from '../utils/errors';

const router = Router();
router.use(authenticate);

const departmentSchema = z.object({
  name: z.string().trim().min(2, 'Department name is required'),
  description: z.string().trim().optional().nullable(),
  headEmployeeId: z.string().trim().optional().nullable(),
});

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;

    const [departments, totalEmployees] = await Promise.all([
      prisma.department.findMany({
        where: { companyId },
        include: {
          head: { select: { id: true, fullName: true, roleTitle: true } },
          _count: { select: { employees: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.employee.count({ where: { companyId } }),
    ]);

      res.json({
        totalEmployees,
        departments: departments.map((d) => ({
          id: d.id,
          name: d.name,
          description: d.description,
          headEmployeeId: d.headEmployeeId,
          headName: d.head?.fullName ?? 'Unassigned',
          employeeCount: d._count.employees,
          createdAt: d.createdAt,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

router.get('/org-chart', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;

    const [company, departments, unassignedEmployees] = await Promise.all([
      prisma.company.findUnique({
        where: { id: companyId },
        select: { id: true, name: true, industry: true },
      }),
      prisma.department.findMany({
        where: { companyId },
        include: {
          head: {
            select: {
              id: true,
              fullName: true,
              roleTitle: true,
              employeeCode: true,
              status: true,
            },
          },
          employees: {
            where: { status: { not: 'INACTIVE' } },
            select: {
              id: true,
              fullName: true,
              roleTitle: true,
              employeeCode: true,
              status: true,
              email: true,
            },
            orderBy: { fullName: 'asc' },
          },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.employee.findMany({
        where: { companyId, departmentId: null, status: { not: 'INACTIVE' } },
        select: {
          id: true,
          fullName: true,
          roleTitle: true,
          employeeCode: true,
          status: true,
          email: true,
        },
        orderBy: { fullName: 'asc' },
      }),
    ]);

    const totalEmployees =
      departments.reduce((sum, d) => sum + d.employees.length, 0) + unassignedEmployees.length;

    res.json({
      company,
      totalEmployees,
      departments: departments.map((d) => ({
        id: d.id,
        name: d.name,
        description: d.description,
        head: d.head,
        members: d.employees.filter((e) => e.id !== d.head?.id),
        totalCount: d.employees.length,
      })),
      unassignedEmployees,
    });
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
      const data = departmentSchema.parse(req.body);

      const department = await prisma.department.create({
        data: {
          companyId,
          name: data.name,
          description: data.description || null,
          headEmployeeId: data.headEmployeeId || null,
        },
        include: {
          head: { select: { id: true, fullName: true } },
          _count: { select: { employees: true } },
        },
      });

      await createAuditLog({
        companyId,
        userId: req.user!.id,
        action: 'DEPARTMENT_CREATED',
        entity: 'department',
        entityId: department.id,
        details: { name: department.name },
        req,
      });

      res.status(201).json({
        id: department.id,
        name: department.name,
        description: department.description,
        headEmployeeId: department.headEmployeeId,
        headName: department.head?.fullName ?? 'Unassigned',
        employeeCount: department._count.employees,
      });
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
      const data = departmentSchema.partial().parse(req.body);

      const id = String(req.params.id);
      const existing = await prisma.department.findFirst({
        where: { id, companyId },
      });
      if (!existing) {
        throw new AppError('Department not found', 404, 'NOT_FOUND');
      }

      const department = await prisma.department.update({
        where: { id: existing.id },
        data: {
          ...(data.name !== undefined && { name: data.name }),
          ...(data.description !== undefined && { description: data.description }),
          ...(data.headEmployeeId !== undefined && {
            headEmployeeId: data.headEmployeeId || null,
          }),
        },
        include: {
          head: { select: { id: true, fullName: true } },
          _count: { select: { employees: true } },
        },
      });

      await createAuditLog({
        companyId,
        userId: req.user!.id,
        action: 'DEPARTMENT_UPDATED',
        entity: 'department',
        entityId: department.id,
        details: { name: department.name },
        req,
      });

      res.json({
        id: department.id,
        name: department.name,
        description: department.description,
        headEmployeeId: department.headEmployeeId,
        headName: department.head?.fullName ?? 'Unassigned',
        employeeCount: department._count.employees,
      });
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
      const existing = await prisma.department.findFirst({
        where: { id, companyId },
      });
      if (!existing) {
        throw new AppError('Department not found', 404, 'NOT_FOUND');
      }

      await prisma.department.delete({ where: { id: existing.id } });

      await createAuditLog({
        companyId,
        userId: req.user!.id,
        action: 'DEPARTMENT_DELETED',
        entity: 'department',
        entityId: existing.id,
        details: { name: existing.name },
        req,
      });

      res.status(204).send();
    } catch (err) {
      next(err);
    }
  }
);

export default router;
