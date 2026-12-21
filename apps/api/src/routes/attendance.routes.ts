import { AttendanceStatus } from '@prisma/client';
import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { createAuditLog } from '../lib/audit';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { AppError } from '../utils/errors';

const router = Router();
router.use(authenticate);

function parseDateOnly(dateStr?: string): Date {
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

const manualRecordSchema = z.object({
  employeeId: z.string().min(1),
  date: z.string().optional(),
  checkIn: z.string().optional().nullable(),
  checkOut: z.string().optional().nullable(),
  status: z.nativeEnum(AttendanceStatus),
  notes: z.string().optional().nullable(),
});

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;
    const dateParam = typeof req.query.date === 'string' ? req.query.date : undefined;
    const targetDate = parseDateOnly(dateParam);

    const [records, totalEmployees, myShift] = await Promise.all([
      prisma.attendance.findMany({
        where: {
          companyId,
          date: targetDate,
          ...(req.user!.role === 'EMPLOYEE' && req.user!.employeeId
            ? { employeeId: req.user!.employeeId }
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
        },
        orderBy: [{ checkIn: 'asc' }, { employee: { fullName: 'asc' } }],
      }),
      prisma.employee.count({ where: { companyId, status: { not: 'INACTIVE' } } }),
      req.user!.employeeId
        ? prisma.attendance.findUnique({
            where: {
              employeeId_date: {
                employeeId: req.user!.employeeId,
                date: parseDateOnly(),
              },
            },
          })
        : Promise.resolve(null),
    ]);

    const presentCount = records.filter((r) => r.status === 'PRESENT' || r.status === 'LATE').length;
    const lateCount = records.filter((r) => r.status === 'LATE').length;
    const onLeaveCount = records.filter((r) => r.status === 'ON_LEAVE').length;
    const absentExplicit = records.filter((r) => r.status === 'ABSENT').length;
    const absentCount = Math.max(absentExplicit, totalEmployees - presentCount - onLeaveCount);

    const pct = (n: number) => (totalEmployees > 0 ? Math.round((n / totalEmployees) * 100) : 0);

      res.json({
        date: targetDate.toISOString().slice(0, 10),
        summary: {
          totalEmployees,
          present: presentCount,
          presentPct: pct(presentCount),
          late: lateCount,
          latePct: pct(lateCount),
          absent: absentCount,
          absentPct: pct(absentCount),
        },
        myShift,
        records,
      });
    } catch (err) {
      next(err);
    }
  });

router.get('/monthly', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;
    const now = new Date();
    const month = Math.min(12, Math.max(1, Number(req.query.month) || now.getMonth() + 1));
    const year = Math.min(2100, Math.max(2020, Number(req.query.year) || now.getFullYear()));

    const startDate = new Date(Date.UTC(year, month - 1, 1));
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const endDate = new Date(Date.UTC(year, month - 1, daysInMonth));

    const employeeWhere =
      req.user!.role === 'EMPLOYEE' && req.user!.employeeId
        ? { companyId, id: req.user!.employeeId }
        : { companyId, status: { not: 'INACTIVE' as const } };

    const [employees, records] = await Promise.all([
      prisma.employee.findMany({
        where: employeeWhere,
        select: {
          id: true,
          fullName: true,
          employeeCode: true,
          roleTitle: true,
          department: { select: { name: true } },
        },
        orderBy: { fullName: 'asc' },
      }),
      prisma.attendance.findMany({
        where: {
          companyId,
          date: { gte: startDate, lte: endDate },
          ...(req.user!.role === 'EMPLOYEE' && req.user!.employeeId
            ? { employeeId: req.user!.employeeId }
            : {}),
        },
        select: {
          employeeId: true,
          date: true,
          status: true,
          workMinutes: true,
        },
      }),
    ]);

    const recordMap = new Map<string, { status: AttendanceStatus; workMinutes: number | null }>();
    for (const r of records) {
      const day = r.date.getUTCDate();
      recordMap.set(`${r.employeeId}:${day}`, { status: r.status, workMinutes: r.workMinutes });
    }

    const matrix = employees.map((emp) => {
      const days: Record<number, { status: AttendanceStatus; workMinutes: number | null }> = {};
      let present = 0;
      let late = 0;
      let onLeave = 0;
      let absent = 0;

      for (let d = 1; d <= daysInMonth; d++) {
        const entry = recordMap.get(`${emp.id}:${d}`);
        if (entry) {
          days[d] = entry;
          if (entry.status === 'PRESENT') present++;
          else if (entry.status === 'LATE') late++;
          else if (entry.status === 'ON_LEAVE') onLeave++;
          else if (entry.status === 'ABSENT') absent++;
        }
      }

      return {
        employee: emp,
        days,
        totals: { present, late, onLeave, absent },
      };
    });

    res.json({
      month,
      year,
      daysInMonth,
      matrix,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/check-in', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;
    const employeeId = req.user!.employeeId;

    if (!employeeId) {
      throw new AppError('No employee profile linked to your account', 400, 'NO_EMPLOYEE_PROFILE');
    }

    const today = parseDateOnly();
    const now = new Date();
    const isLate = now.getHours() > 9 || (now.getHours() === 9 && now.getMinutes() > 15);

    const existing = await prisma.attendance.findUnique({
      where: { employeeId_date: { employeeId, date: today } },
    });

    if (existing?.checkIn) {
      throw new AppError('You have already checked in today', 409, 'ALREADY_CHECKED_IN');
    }

    const record = await prisma.attendance.upsert({
      where: { employeeId_date: { employeeId, date: today } },
      update: {
        checkIn: now,
        status: isLate ? 'LATE' : 'PRESENT',
      },
      create: {
        companyId,
        employeeId,
        date: today,
        checkIn: now,
        status: isLate ? 'LATE' : 'PRESENT',
      },
    });

    await createAuditLog({
      companyId,
      userId: req.user!.id,
      action: 'ATTENDANCE_CHECK_IN',
      entity: 'attendance',
      entityId: record.id,
      req,
    });

    res.status(201).json(record);
  } catch (err) {
    next(err);
  }
});

router.post('/check-out', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;
    const employeeId = req.user!.employeeId;

    if (!employeeId) {
      throw new AppError('No employee profile linked to your account', 400, 'NO_EMPLOYEE_PROFILE');
    }

    const today = parseDateOnly();
    const existing = await prisma.attendance.findUnique({
      where: { employeeId_date: { employeeId, date: today } },
    });

    if (!existing || !existing.checkIn) {
      throw new AppError('Please check in before checking out', 400, 'NOT_CHECKED_IN');
    }

    const now = new Date();
    const workMinutes = Math.max(
      0,
      Math.round((now.getTime() - existing.checkIn.getTime()) / 60000)
    );

    const record = await prisma.attendance.update({
      where: { id: existing.id },
      data: {
        checkOut: now,
        workMinutes,
      },
    });

    await createAuditLog({
      companyId,
      userId: req.user!.id,
      action: 'ATTENDANCE_CHECK_OUT',
      entity: 'attendance',
      entityId: record.id,
      details: { workMinutes },
      req,
    });

    res.json(record);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/record',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const data = manualRecordSchema.parse(req.body);
      const date = parseDateOnly(data.date);

      const employee = await prisma.employee.findFirst({
        where: { id: data.employeeId, companyId },
      });
      if (!employee) {
        throw new AppError('Employee not found', 404, 'NOT_FOUND');
      }

      const checkIn = data.checkIn ? new Date(data.checkIn) : null;
      const checkOut = data.checkOut ? new Date(data.checkOut) : null;
      const workMinutes =
        checkIn && checkOut
          ? Math.max(0, Math.round((checkOut.getTime() - checkIn.getTime()) / 60000))
          : null;

      const record = await prisma.attendance.upsert({
        where: { employeeId_date: { employeeId: data.employeeId, date } },
        update: { checkIn, checkOut, workMinutes, status: data.status, notes: data.notes ?? null },
        create: {
          companyId,
          employeeId: data.employeeId,
          date,
          checkIn,
          checkOut,
          workMinutes,
          status: data.status,
          notes: data.notes ?? null,
        },
        include: { employee: { select: { id: true, fullName: true } } },
      });

      res.status(201).json(record);
    } catch (err) {
      next(err);
    }
  }
);

export default router;
