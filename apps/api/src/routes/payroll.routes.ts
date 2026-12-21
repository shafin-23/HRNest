import { PayrollStatus } from '@prisma/client';
import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { createAuditLog } from '../lib/audit';
import { createNotifications } from '../lib/notify';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { AppError } from '../utils/errors';

const router = Router();
router.use(authenticate);

const runPayrollSchema = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2020).max(2100),
  markAllPaid: z.boolean().default(true),
});

const updatePayrollSchema = z.object({
  basicSalary: z.coerce.number().min(0).optional(),
  allowances: z.coerce.number().min(0).optional(),
  deductions: z.coerce.number().min(0).optional(),
  status: z.nativeEnum(PayrollStatus).optional(),
});

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;
    const now = new Date();
    const month = Number(req.query.month) || now.getMonth() + 1;
    const year = Number(req.query.year) || now.getFullYear();

    const employeeFilter =
      req.user!.role === 'EMPLOYEE' && req.user!.employeeId
        ? { employeeId: req.user!.employeeId }
        : {};

    const [records, activeEmployeeCount] = await Promise.all([
      prisma.payroll.findMany({
        where: { companyId, month, year, ...employeeFilter },
        include: {
          employee: {
            select: {
              id: true,
              fullName: true,
              employeeCode: true,
              roleTitle: true,
              department: { select: { name: true } },
            },
          },
        },
        orderBy: { employee: { fullName: 'asc' } },
      }),
      prisma.employee.count({ where: { companyId, status: { not: 'INACTIVE' } } }),
    ]);

    const mapped = records.map((r) => ({
      ...r,
      basicSalary: Number(r.basicSalary),
      allowances: Number(r.allowances),
      deductions: Number(r.deductions),
      netPay: Number(r.netPay),
    }));

    const totalPayout = mapped.reduce((sum, r) => sum + r.netPay, 0);
    const totalDeductions = mapped.reduce((sum, r) => sum + r.deductions, 0);
    const paidCount = mapped.filter((r) => r.status === 'PAID').length;
    const pendingCount = mapped.filter((r) => r.status === 'PENDING').length;

    res.json({
      month,
      year,
      summary: {
        totalPayout,
        totalDeductions,
        employeeCount: mapped.length || activeEmployeeCount,
        paidCount,
        pendingCount,
      },
      records: mapped,
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/run',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const { month, year, markAllPaid } = runPayrollSchema.parse(req.body);

      const employees = await prisma.employee.findMany({
        where: { companyId, status: { not: 'INACTIVE' } },
      });

      const now = new Date();
      let createdCount = 0;
      let paidCount = 0;

      await prisma.$transaction(async (tx) => {
        for (const emp of employees) {
          const existing = await tx.payroll.findUnique({
            where: { employeeId_month_year: { employeeId: emp.id, month, year } },
          });

          const basic = Number(emp.baseSalary);
          const allowances = Number(emp.allowances);
          const deductions = Number(emp.deductions);
          const netPay = Math.max(0, basic + allowances - deductions);

          if (!existing) {
            await tx.payroll.create({
              data: {
                companyId,
                employeeId: emp.id,
                month,
                year,
                basicSalary: basic,
                allowances,
                deductions,
                netPay,
                status: markAllPaid ? 'PAID' : 'PENDING',
                paidAt: markAllPaid ? now : null,
              },
            });
            createdCount++;
            if (markAllPaid) paidCount++;
          } else if (markAllPaid && existing.status === 'PENDING') {
            await tx.payroll.update({
              where: { id: existing.id },
              data: { status: 'PAID', paidAt: now },
            });
            paidCount++;
          }
        }
      });

      await createAuditLog({
        companyId,
        userId: req.user!.id,
        action: 'PAYROLL_RUN',
        entity: 'payroll',
        details: { month, year, createdCount, paidCount },
        req,
      });

      await createNotifications({
        companyId,
        type: 'PAYROLL',
        title: 'Payroll Processed',
        message: `Payroll cycle ${month}/${year} has been processed (${paidCount} salaries disbursed). Payslips are now available.`,
        link: '/payroll',
      });

      res.json({
        message: `Payroll cycle processed (${paidCount} paid, ${createdCount} generated)`,
        createdCount,
        paidCount,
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
      const data = updatePayrollSchema.parse(req.body);

      const id = String(req.params.id);
      const existing = await prisma.payroll.findFirst({
        where: { id, companyId },
      });
      if (!existing) {
        throw new AppError('Payroll record not found', 404, 'NOT_FOUND');
      }

      const basic = data.basicSalary ?? Number(existing.basicSalary);
      const allowances = data.allowances ?? Number(existing.allowances);
      const deductions = data.deductions ?? Number(existing.deductions);
      const netPay = Math.max(0, basic + allowances - deductions);

      const updated = await prisma.payroll.update({
        where: { id: existing.id },
        data: {
          basicSalary: basic,
          allowances,
          deductions,
          netPay,
          ...(data.status && {
            status: data.status,
            paidAt: data.status === 'PAID' ? new Date() : null,
          }),
        },
        include: { employee: { select: { id: true, fullName: true } } },
      });

      await createAuditLog({
        companyId,
        userId: req.user!.id,
        action: 'PAYROLL_UPDATED',
        entity: 'payroll',
        entityId: updated.id,
        details: { employeeName: updated.employee.fullName, status: updated.status, netPay },
        req,
      });

      res.json({
        ...updated,
        basicSalary: Number(updated.basicSalary),
        allowances: Number(updated.allowances),
        deductions: Number(updated.deductions),
        netPay: Number(updated.netPay),
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
