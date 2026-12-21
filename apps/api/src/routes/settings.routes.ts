import { UserRole } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { createAuditLog } from '../lib/audit';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { AppError } from '../utils/errors';

const router = Router();
router.use(authenticate);

const updateCompanySchema = z.object({
  name: z.string().trim().min(2, 'Company name is required'),
  industry: z.string().trim().min(2, 'Industry is required'),
  workWeek: z.string().trim().min(2, 'Work week is required'),
});

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required'),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  roleTitle: z.string().trim().min(2).optional(),
});

const createTeamUserSchema = z.object({
  employeeId: z.string().optional().nullable(),
  fullName: z.string().trim().min(2, 'Full name is required'),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  role: z.nativeEnum(UserRole).default('EMPLOYEE'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const updateTeamUserSchema = z.object({
  role: z.nativeEnum(UserRole).optional(),
  password: z.string().min(6, 'Password must be at least 6 characters').optional(),
});

const ROLE_PERMISSIONS = [
  { role: 'Admin', employees: '✓', leave: '✓', payroll: '✓', settings: '✓' },
  { role: 'HR Manager', employees: '✓', leave: '✓', payroll: '✓', settings: '—' },
  { role: 'Employee', employees: 'View own', leave: 'Apply', payroll: 'View own', settings: '—' },
];

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;

    const [company, user, auditLogs, users, employeesWithoutLogin] = await Promise.all([
      prisma.company.findUnique({ where: { id: companyId } }),
      prisma.user.findUnique({
        where: { id: req.user!.id },
        include: { employee: { select: { id: true, roleTitle: true } } },
      }),
      req.user!.role === 'ADMIN' || req.user!.role === 'HR_MANAGER'
        ? prisma.auditLog.findMany({
            where: { companyId },
            include: { user: { select: { fullName: true, email: true } } },
            orderBy: { createdAt: 'desc' },
            take: 25,
          })
        : Promise.resolve([]),
      req.user!.role === 'ADMIN' || req.user!.role === 'HR_MANAGER'
        ? prisma.user.findMany({
            where: { companyId },
            select: {
              id: true,
              fullName: true,
              email: true,
              role: true,
              createdAt: true,
              employee: {
                select: {
                  id: true,
                  employeeCode: true,
                  roleTitle: true,
                  department: { select: { name: true } },
                },
              },
            },
            orderBy: { createdAt: 'asc' },
          })
        : Promise.resolve([]),
      req.user!.role === 'ADMIN' || req.user!.role === 'HR_MANAGER'
        ? prisma.employee.findMany({
            where: { companyId, userId: null, status: { not: 'INACTIVE' } },
            select: {
              id: true,
              fullName: true,
              email: true,
              employeeCode: true,
              roleTitle: true,
              department: { select: { name: true } },
            },
            orderBy: { fullName: 'asc' },
          })
        : Promise.resolve([]),
    ]);

    res.json({
      company,
      profile: user
        ? {
            id: user.id,
            fullName: user.fullName,
            email: user.email,
            role: user.role,
            roleTitle: user.employee?.roleTitle ?? (user.role === 'ADMIN' ? 'HR Admin' : user.role),
          }
        : null,
      rolePermissions: ROLE_PERMISSIONS,
      auditLogs,
      teamUsers: users,
      employeesWithoutLogin,
    });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/company',
  requireRole('ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const data = updateCompanySchema.parse(req.body);

      const company = await prisma.company.update({
        where: { id: companyId },
        data: {
          name: data.name,
          industry: data.industry,
          workWeek: data.workWeek,
        },
      });

      await createAuditLog({
        companyId,
        userId: req.user!.id,
        action: 'COMPANY_SETTINGS_UPDATED',
        entity: 'company',
        entityId: company.id,
        details: data,
        req,
      });

      res.json(company);
    } catch (err) {
      next(err);
    }
  }
);

router.patch('/profile', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = updateProfileSchema.parse(req.body);

    const existingEmail = await prisma.user.findFirst({
      where: { email: data.email, id: { not: req.user!.id } },
    });
    if (existingEmail) {
      throw new AppError('This email is already in use', 409, 'EMAIL_EXISTS');
    }

    const updatedUser = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        fullName: data.fullName,
        email: data.email,
      },
      include: { employee: { select: { id: true, roleTitle: true } } },
    });

    if (updatedUser.employee) {
      await prisma.employee.update({
        where: { id: updatedUser.employee.id },
        data: {
          fullName: data.fullName,
          email: data.email,
          ...(data.roleTitle ? { roleTitle: data.roleTitle } : {}),
        },
      });
    }

    await createAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      action: 'PROFILE_UPDATED',
      entity: 'user',
      entityId: updatedUser.id,
      req,
    });

    res.json({
      id: updatedUser.id,
      fullName: updatedUser.fullName,
      email: updatedUser.email,
      role: updatedUser.role,
      roleTitle:
        data.roleTitle ??
        updatedUser.employee?.roleTitle ??
        (updatedUser.role === 'ADMIN' ? 'HR Admin' : updatedUser.role),
    });
  } catch (err) {
    next(err);
  }
});

// Create login account for an existing employee or invite new HR/Admin member
router.post(
  '/users',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const data = createTeamUserSchema.parse(req.body);

      if (
        req.user!.role !== 'ADMIN' &&
        (data.role === 'ADMIN' || data.role === 'HR_MANAGER')
      ) {
        throw new AppError(
          'Only workspace Admins can create Admin or HR Manager accounts',
          403,
          'FORBIDDEN'
        );
      }

      const existingEmail = await prisma.user.findUnique({ where: { email: data.email } });
      if (existingEmail) {
        throw new AppError('A login account with this email already exists', 409, 'EMAIL_EXISTS');
      }

      const passwordHash = await bcrypt.hash(data.password, 10);

      const createdUser = await prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            companyId,
            email: data.email,
            passwordHash,
            fullName: data.fullName,
            role: data.role,
          },
          select: { id: true, fullName: true, email: true, role: true, createdAt: true },
        });

        if (data.employeeId) {
          const emp = await tx.employee.findFirst({
            where: { id: data.employeeId, companyId },
          });
          if (emp && !emp.userId) {
            await tx.employee.update({
              where: { id: emp.id },
              data: { userId: user.id, email: data.email },
            });
          }
        } else {
          // Also ensure linked employee profile exists so Attendance/Leave/Payslips work cleanly
          const empCount = await tx.employee.count({ where: { companyId } });
          await tx.employee.create({
            data: {
              companyId,
              userId: user.id,
              employeeCode: `EMP-${String(empCount + 1).padStart(3, '0')}`,
              fullName: data.fullName,
              email: data.email,
              roleTitle:
                data.role === 'ADMIN'
                  ? 'HR Admin'
                  : data.role === 'HR_MANAGER'
                    ? 'HR Manager'
                    : 'Team Member',
              status: 'ACTIVE',
            },
          });
        }

        return user;
      });

      await createAuditLog({
        companyId,
        userId: req.user!.id,
        action: 'LOGIN_ACCOUNT_CREATED',
        entity: 'user',
        entityId: createdUser.id,
        details: { email: createdUser.email, role: createdUser.role },
        req,
      });

      res.status(201).json(createdUser);
    } catch (err) {
      next(err);
    }
  }
);

// Update a team member's role or reset their password
router.patch(
  '/users/:id',
  requireRole('ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const id = String(req.params.id);
      const data = updateTeamUserSchema.parse(req.body);

      const target = await prisma.user.findFirst({ where: { id, companyId } });
      if (!target) {
        throw new AppError('User account not found', 404, 'NOT_FOUND');
      }

      if (target.id === req.user!.id && data.role && data.role !== 'ADMIN') {
        throw new AppError('You cannot downgrade your own Admin role', 400, 'CANNOT_DOWNGRADE_SELF');
      }

      const passwordHash = data.password ? await bcrypt.hash(data.password, 10) : undefined;

      const updated = await prisma.user.update({
        where: { id: target.id },
        data: {
          ...(data.role && { role: data.role }),
          ...(passwordHash && { passwordHash }),
        },
        select: { id: true, fullName: true, email: true, role: true },
      });

      await createAuditLog({
        companyId,
        userId: req.user!.id,
        action: data.password ? 'USER_PASSWORD_RESET' : 'USER_ROLE_UPDATED',
        entity: 'user',
        entityId: updated.id,
        details: { email: updated.email, role: updated.role },
        req,
      });

      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

export default router;
