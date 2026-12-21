import { NextFunction, Request, Response, Router } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';

const router = Router();
router.use(authenticate);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;
    const now = new Date();
    const todayUtc = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    const fourteenDaysAgo = new Date(todayUtc.getTime() - 13 * 86400000);

    const [
      company,
      employees,
      departments,
      recentAttendance,
      leaveRequests,
      openJobs,
      candidates,
    ] = await Promise.all([
      prisma.company.findUnique({ where: { id: companyId } }),
      prisma.employee.findMany({
        where: { companyId },
        include: { department: { select: { id: true, name: true } } },
      }),
      prisma.department.findMany({
        where: { companyId },
        select: { id: true, name: true },
      }),
      prisma.attendance.findMany({
        where: { companyId, date: { gte: fourteenDaysAgo, lte: todayUtc } },
        select: { date: true, status: true },
      }),
      prisma.leaveRequest.findMany({
        where: { companyId },
        select: { leaveType: true, days: true, status: true },
      }),
      prisma.jobPosting.count({ where: { companyId, status: 'OPEN' } }),
      prisma.candidate.findMany({
        where: { companyId },
        select: { stage: true },
      }),
    ]);

    const activeEmployees = employees.filter((e) => e.status !== 'INACTIVE');
    const monthlyPayrollBurn = activeEmployees.reduce(
      (sum, e) => sum + Math.max(0, Number(e.baseSalary) + Number(e.allowances) - Number(e.deductions)),
      0
    );
    const averageSalary =
      activeEmployees.length > 0 ? Math.round(monthlyPayrollBurn / activeEmployees.length) : 0;

    // Payroll by department
    const deptMap = new Map<string, { name: string; totalNetPay: number; employeeCount: number }>();
    for (const d of departments) {
      deptMap.set(d.id, { name: d.name, totalNetPay: 0, employeeCount: 0 });
    }
    let unassignedPay = 0;
    let unassignedCount = 0;

    for (const emp of activeEmployees) {
      const net = Math.max(0, Number(emp.baseSalary) + Number(emp.allowances) - Number(emp.deductions));
      if (emp.departmentId && deptMap.has(emp.departmentId)) {
        const entry = deptMap.get(emp.departmentId)!;
        entry.totalNetPay += net;
        entry.employeeCount += 1;
      } else {
        unassignedPay += net;
        unassignedCount += 1;
      }
    }

    const payrollByDepartment = Array.from(deptMap.values())
      .map((d) => ({
        department: d.name,
        totalNetPay: Math.round(d.totalNetPay),
        employeeCount: d.employeeCount,
        avgSalary: d.employeeCount > 0 ? Math.round(d.totalNetPay / d.employeeCount) : 0,
      }))
      .filter((d) => d.employeeCount > 0)
      .sort((a, b) => b.totalNetPay - a.totalNetPay);

    if (unassignedCount > 0) {
      payrollByDepartment.push({
        department: 'Unassigned',
        totalNetPay: Math.round(unassignedPay),
        employeeCount: unassignedCount,
        avgSalary: Math.round(unassignedPay / unassignedCount),
      });
    }

    // 14-day attendance trend
    const attendanceByDay = new Map<string, { present: number; late: number; onLeave: number; absent: number }>();
    for (let i = 0; i < 14; i++) {
      const d = new Date(fourteenDaysAgo.getTime() + i * 86400000);
      const key = d.toISOString().slice(0, 10);
      attendanceByDay.set(key, { present: 0, late: 0, onLeave: 0, absent: 0 });
    }
    for (const rec of recentAttendance) {
      const key = rec.date.toISOString().slice(0, 10);
      const bucket = attendanceByDay.get(key);
      if (!bucket) continue;
      if (rec.status === 'PRESENT') bucket.present += 1;
      else if (rec.status === 'LATE') bucket.late += 1;
      else if (rec.status === 'ON_LEAVE') bucket.onLeave += 1;
      else if (rec.status === 'ABSENT') bucket.absent += 1;
    }

    const attendanceTrend = Array.from(attendanceByDay.entries()).map(([date, counts]) => {
      const d = new Date(`${date}T00:00:00Z`);
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
      const totalLogged = counts.present + counts.late + counts.onLeave + counts.absent;
      const rate =
        totalLogged > 0 ? Math.round(((counts.present + counts.late) / totalLogged) * 100) : 0;
      return { date, label, ...counts, rate };
    });

    // Leave type distribution
    const leaveTypes = ['ANNUAL', 'SICK', 'CASUAL', 'UNPAID'] as const;
    const leaveDistribution = leaveTypes.map((type) => {
      const matching = leaveRequests.filter((l) => l.leaveType === type);
      return {
        type,
        count: matching.length,
        totalDays: matching.reduce((sum, l) => sum + l.days, 0),
      };
    });

    // Status breakdown
    const statuses = ['ACTIVE', 'ON_LEAVE', 'PROBATION', 'INACTIVE'] as const;
    const statusBreakdown = statuses.map((status) => ({
      status,
      count: employees.filter((e) => e.status === status).length,
    }));

    // Recruitment funnel
    const stages = ['APPLIED', 'SCREENING', 'INTERVIEW', 'OFFER', 'HIRED'] as const;
    const recruitmentFunnel = stages.map((stage) => ({
      stage,
      count: candidates.filter((c) => c.stage === stage).length,
    }));

    const loggedDays = attendanceTrend.filter((d) => d.present + d.late + d.onLeave + d.absent > 0);
    const avgAttendanceRate =
      loggedDays.length > 0
        ? Math.round(loggedDays.reduce((s, d) => s + d.rate, 0) / loggedDays.length)
        : 0;

    res.json({
      companyName: company?.name ?? 'HRNest',
      generatedAt: new Date().toISOString(),
      overview: {
        totalEmployees: activeEmployees.length,
        departmentCount: departments.length,
        monthlyPayrollBurn: Math.round(monthlyPayrollBurn),
        averageSalary,
        avgAttendanceRate,
        openJobs,
        totalCandidates: candidates.length,
      },
      payrollByDepartment,
      attendanceTrend,
      leaveDistribution,
      statusBreakdown,
      recruitmentFunnel,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
