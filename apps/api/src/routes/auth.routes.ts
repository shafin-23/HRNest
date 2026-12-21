import bcrypt from 'bcryptjs';
import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { createAuditLog } from '../lib/audit';
import { prisma } from '../lib/prisma';
import { authenticate, signToken } from '../middleware/auth';
import { AppError } from '../utils/errors';

const router = Router();

const registerSchema = z.object({
  companyName: z.string().trim().min(2, 'Company name must be at least 2 characters'),
  industry: z.string().trim().min(2).default('Software'),
  workWeek: z.string().trim().min(2).default('Sun – Thu'),
  fullName: z.string().trim().min(2, 'Full name is required'),
  email: z.string().trim().email('Valid work email is required').toLowerCase(),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid work email is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

router.post('/register', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = registerSchema.parse(req.body);

    const existingUser = await prisma.user.findUnique({ where: { email: data.email } });
    if (existingUser) {
      throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(data.password, 10);

    const result = await prisma.$transaction(async (tx) => {
      const company = await tx.company.create({
        data: {
          name: data.companyName,
          industry: data.industry,
          workWeek: data.workWeek,
        },
      });

      const user = await tx.user.create({
        data: {
          companyId: company.id,
          email: data.email,
          passwordHash,
          fullName: data.fullName,
          role: 'ADMIN',
        },
      });

      const hrDept = await tx.department.create({
        data: {
          companyId: company.id,
          name: 'HR',
          description: 'Human Resources & People Operations',
        },
      });

      const employee = await tx.employee.create({
        data: {
          companyId: company.id,
          userId: user.id,
          employeeCode: 'EMP-001',
          fullName: data.fullName,
          email: data.email,
          departmentId: hrDept.id,
          roleTitle: 'HR Admin',
          status: 'ACTIVE',
          baseSalary: 85000,
          allowances: 15000,
          deductions: 8000,
        },
      });

      await tx.department.update({
        where: { id: hrDept.id },
        data: { headEmployeeId: employee.id },
      });

      return { company, user, employee };
    });

    await createAuditLog({
      companyId: result.company.id,
      userId: result.user.id,
      action: 'WORKSPACE_CREATED',
      entity: 'company',
      entityId: result.company.id,
      details: { companyName: result.company.name, adminEmail: result.user.email },
      req,
    });

    const token = signToken({
      userId: result.user.id,
      companyId: result.company.id,
      role: result.user.role,
    });

    res.status(201).json({
      token,
      user: {
        id: result.user.id,
        companyId: result.user.companyId,
        email: result.user.email,
        fullName: result.user.fullName,
        role: result.user.role,
        employeeId: result.employee.id,
      },
      company: result.company,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = loginSchema.parse(req.body);

    const user = await prisma.user.findUnique({
      where: { email: data.email },
      include: {
        company: true,
        employee: { select: { id: true, roleTitle: true } },
      },
    });

    if (!user) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const valid = await bcrypt.compare(data.password, user.passwordHash);
    if (!valid) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const token = signToken({
      userId: user.id,
      companyId: user.companyId,
      role: user.role,
    });

    await createAuditLog({
      companyId: user.companyId,
      userId: user.id,
      action: 'USER_LOGIN',
      entity: 'user',
      entityId: user.id,
      req,
    });

    res.json({
      token,
      user: {
        id: user.id,
        companyId: user.companyId,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        roleTitle: user.employee?.roleTitle ?? (user.role === 'ADMIN' ? 'HR Admin' : user.role),
        employeeId: user.employee?.id ?? null,
      },
      company: user.company,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      include: {
        company: true,
        employee: {
          select: { id: true, roleTitle: true, employeeCode: true, department: { select: { id: true, name: true } } },
        },
      },
    });

    if (!user) {
      throw new AppError('User not found', 404, 'NOT_FOUND');
    }

    res.json({
      user: {
        id: user.id,
        companyId: user.companyId,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        roleTitle: user.employee?.roleTitle ?? (user.role === 'ADMIN' ? 'HR Admin' : user.role),
        employeeId: user.employee?.id ?? null,
      },
      company: user.company,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
