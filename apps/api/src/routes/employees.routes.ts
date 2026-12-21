import { EmployeeStatus, Prisma, UserRole } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { createAuditLog } from '../lib/audit';
import { createNotifications } from '../lib/notify';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { AppError } from '../utils/errors';

const router = Router();
router.use(authenticate);

const createEmployeeSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required'),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  phone: z.string().trim().optional().nullable(),
  employeeCode: z.string().trim().min(2).optional(),
  departmentId: z.string().trim().optional().nullable(),
  roleTitle: z.string().trim().min(2, 'Role title is required'),
  status: z.nativeEnum(EmployeeStatus).default('ACTIVE'),
  baseSalary: z.coerce.number().min(0).default(50000),
  allowances: z.coerce.number().min(0).default(5000),
  deductions: z.coerce.number().min(0).default(3000),
  joinDate: z.string().optional(),
  createLogin: z.boolean().default(false),
  accountRole: z.nativeEnum(UserRole).default('EMPLOYEE'),
  password: z.string().min(6, 'Password must be at least 6 characters').optional(),
});

const updateEmployeeSchema = createEmployeeSchema.partial();

const bulkImportSchema = z.object({
  employees: z
    .array(
      z.object({
        fullName: z.string().trim().min(2),
        email: z.string().trim().email().toLowerCase(),
        phone: z.string().trim().optional().nullable(),
        employeeCode: z.string().trim().optional(),
        department: z.string().trim().optional().nullable(),
        roleTitle: z.string().trim().min(2),
        status: z.nativeEnum(EmployeeStatus).default('ACTIVE'),
        baseSalary: z.coerce.number().min(0).default(50000),
        allowances: z.coerce.number().min(0).default(5000),
        deductions: z.coerce.number().min(0).default(3000),
      })
    )
    .min(1, 'Provide at least one employee row')
    .max(200, 'Maximum 200 employees per CSV import'),
});

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const departmentId =
      typeof req.query.departmentId === 'string' && req.query.departmentId !== 'all'
        ? req.query.departmentId.trim()
        : undefined;
    const status =
      typeof req.query.status === 'string' && req.query.status !== 'all'
        ? (req.query.status.trim() as EmployeeStatus)
        : undefined;

    const where: Prisma.EmployeeWhereInput = { companyId };

    if (req.user!.role === 'EMPLOYEE' && req.user!.employeeId) {
      where.id = req.user!.employeeId;
    }

    if (departmentId) {
      where.departmentId = departmentId;
    }

    if (status && Object.values(EmployeeStatus).includes(status)) {
      where.status = status;
    }

    if (search) {
      where.OR = [
        { fullName: { contains: search, mode: 'insensitive' } },
        { roleTitle: { contains: search, mode: 'insensitive' } },
        { employeeCode: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [employees, totalCount] = await Promise.all([
      prisma.employee.findMany({
        where,
        include: {
          department: { select: { id: true, name: true } },
          user: { select: { id: true, role: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.employee.count({ where: { companyId } }),
    ]);

    res.json({
      totalCount,
      employees: employees.map((e) => ({
        ...e,
        baseSalary: Number(e.baseSalary),
        allowances: Number(e.allowances),
        deductions: Number(e.deductions),
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;
    const id = String(req.params.id);
    const employee = await prisma.employee.findFirst({
      where: { id, companyId },
      include: { department: { select: { id: true, name: true } } },
    });

    if (!employee) {
      throw new AppError('Employee not found', 404, 'NOT_FOUND');
    }

    if (req.user!.role === 'EMPLOYEE' && req.user!.employeeId !== employee.id) {
      throw new AppError('You can only view your own profile', 403, 'FORBIDDEN');
    }

    res.json({
      ...employee,
      baseSalary: Number(employee.baseSalary),
      allowances: Number(employee.allowances),
      deductions: Number(employee.deductions),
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
      const data = createEmployeeSchema.parse(req.body);

      const count = await prisma.employee.count({ where: { companyId } });
      const employeeCode =
        data.employeeCode || `EMP-${String(count + 1).padStart(3, '0')}`;

      if (data.createLogin) {
        if (!data.password || data.password.length < 6) {
          throw new AppError(
            'Initial password (min 6 characters) is required to enable login access',
            400,
            'PASSWORD_REQUIRED'
          );
        }
        if (
          req.user!.role !== 'ADMIN' &&
          (data.accountRole === 'ADMIN' || data.accountRole === 'HR_MANAGER')
        ) {
          throw new AppError(
            'Only workspace Admins can create Admin or HR Manager accounts',
            403,
            'FORBIDDEN'
          );
        }
        const existingUser = await prisma.user.findUnique({ where: { email: data.email } });
        if (existingUser) {
          throw new AppError(
            'A login account with this email already exists',
            409,
            'EMAIL_EXISTS'
          );
        }
      }

      const passwordHash = data.createLogin && data.password
        ? await bcrypt.hash(data.password, 10)
        : null;

      const employee = await prisma.$transaction(async (tx) => {
        let userId: string | null = null;
        if (data.createLogin && passwordHash) {
          const user = await tx.user.create({
            data: {
              companyId,
              email: data.email,
              passwordHash,
              fullName: data.fullName,
              role: data.accountRole,
            },
          });
          userId = user.id;
        }

        return tx.employee.create({
          data: {
            companyId,
            userId,
            employeeCode,
            fullName: data.fullName,
            email: data.email,
            phone: data.phone || null,
            departmentId: data.departmentId || null,
            roleTitle: data.roleTitle,
            status: data.status,
            baseSalary: data.baseSalary,
            allowances: data.allowances,
            deductions: data.deductions,
            joinDate: data.joinDate ? new Date(data.joinDate) : new Date(),
          },
          include: {
            department: { select: { id: true, name: true } },
            user: { select: { id: true, role: true } },
          },
        });
      });

      await createAuditLog({
        companyId,
        userId: req.user!.id,
        action: 'EMPLOYEE_CREATED',
        entity: 'employee',
        entityId: employee.id,
        details: { fullName: employee.fullName, roleTitle: employee.roleTitle },
        req,
      });

      await createNotifications({
        companyId,
        roles: ['ADMIN', 'HR_MANAGER'],
        type: 'EMPLOYEE',
        title: 'New Employee Added',
        message: `${employee.fullName} joined as ${employee.roleTitle}${employee.department?.name ? ` in ${employee.department.name}` : ''}.`,
        link: `/employees?employee=${employee.id}`,
      });

      res.status(201).json({
        ...employee,
        baseSalary: Number(employee.baseSalary),
        allowances: Number(employee.allowances),
        deductions: Number(employee.deductions),
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/bulk',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const { employees: rows } = bulkImportSchema.parse(req.body);

      const [existingDepts, existingEmps] = await Promise.all([
        prisma.department.findMany({ where: { companyId }, select: { id: true, name: true } }),
        prisma.employee.findMany({ where: { companyId }, select: { email: true, employeeCode: true } }),
      ]);

      const deptByName = new Map(existingDepts.map((d) => [d.name.toLowerCase(), d.id]));
      const usedEmails = new Set(existingEmps.map((e) => e.email.toLowerCase()));
      const usedCodes = new Set(existingEmps.map((e) => e.employeeCode.toLowerCase()));

      let nextNum = existingEmps.length + 1;
      let imported = 0;
      const skipped: { email: string; reason: string }[] = [];

      await prisma.$transaction(async (tx) => {
        for (const row of rows) {
          if (usedEmails.has(row.email)) {
            skipped.push({ email: row.email, reason: 'Email already exists' });
            continue;
          }

          let code = row.employeeCode?.trim() || '';
          if (!code || usedCodes.has(code.toLowerCase())) {
            do {
              code = `EMP-${String(nextNum++).padStart(3, '0')}`;
            } while (usedCodes.has(code.toLowerCase()));
          }

          const departmentId = row.department
            ? deptByName.get(row.department.toLowerCase()) ?? null
            : null;

          await tx.employee.create({
            data: {
              companyId,
              employeeCode: code,
              fullName: row.fullName,
              email: row.email,
              phone: row.phone || null,
              departmentId,
              roleTitle: row.roleTitle,
              status: row.status,
              baseSalary: row.baseSalary,
              allowances: row.allowances,
              deductions: row.deductions,
            },
          });

          usedEmails.add(row.email);
          usedCodes.add(code.toLowerCase());
          imported++;
        }
      });

      await createAuditLog({
        companyId,
        userId: req.user!.id,
        action: 'EMPLOYEES_BULK_IMPORTED',
        entity: 'employee',
        details: { imported, skippedCount: skipped.length },
        req,
      });

      res.status(201).json({
        imported,
        skippedCount: skipped.length,
        skipped,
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
      const data = updateEmployeeSchema.parse(req.body);

      const id = String(req.params.id);
      const existing = await prisma.employee.findFirst({
        where: { id, companyId },
      });
      if (!existing) {
        throw new AppError('Employee not found', 404, 'NOT_FOUND');
      }

      const employee = await prisma.employee.update({
        where: { id: existing.id },
        data: {
          ...(data.fullName !== undefined && { fullName: data.fullName }),
          ...(data.email !== undefined && { email: data.email }),
          ...(data.phone !== undefined && { phone: data.phone }),
          ...(data.employeeCode !== undefined && { employeeCode: data.employeeCode }),
          ...(data.departmentId !== undefined && { departmentId: data.departmentId || null }),
          ...(data.roleTitle !== undefined && { roleTitle: data.roleTitle }),
          ...(data.status !== undefined && { status: data.status }),
          ...(data.baseSalary !== undefined && { baseSalary: data.baseSalary }),
          ...(data.allowances !== undefined && { allowances: data.allowances }),
          ...(data.deductions !== undefined && { deductions: data.deductions }),
          ...(data.joinDate !== undefined && { joinDate: new Date(data.joinDate) }),
        },
        include: { department: { select: { id: true, name: true } } },
      });

      await createAuditLog({
        companyId,
        userId: req.user!.id,
        action: 'EMPLOYEE_UPDATED',
        entity: 'employee',
        entityId: employee.id,
        details: { fullName: employee.fullName, status: employee.status },
        req,
      });

      res.json({
        ...employee,
        baseSalary: Number(employee.baseSalary),
        allowances: Number(employee.allowances),
        deductions: Number(employee.deductions),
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
      const existing = await prisma.employee.findFirst({
        where: { id, companyId },
      });
      if (!existing) {
        throw new AppError('Employee not found', 404, 'NOT_FOUND');
      }

      await prisma.employee.delete({ where: { id: existing.id } });

      await createAuditLog({
        companyId,
        userId: req.user!.id,
        action: 'EMPLOYEE_DELETED',
        entity: 'employee',
        entityId: existing.id,
        details: { fullName: existing.fullName },
        req,
      });

      res.status(204).send();
    } catch (err) {
      next(err);
    }
  }
);

export default router;
