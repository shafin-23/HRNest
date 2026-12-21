import { NextFunction, Request, Response, Router } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';

const router = Router();
router.use(authenticate);

function getTodayUtcDate(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;
    const today = getTodayUtcDate();
    const startOfMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));

    // Consolidated parallel queries (6 queries instead of 9+) for fast cloud DB latency
    const [
      employees,
      pendingLeaveRequests,
      presentToday,
      openPositions,
      totalCandidates,
      departments,
    ] = await Promise.all([
      prisma.employee.findMany({
        where: { companyId, status: { not: 'INACTIVE' } },
        select: { status: true, joinDate: true },
      }),
      prisma.leaveRequest.count({ where: { companyId, status: 'PENDING' } }),
      prisma.attendance.count({
        where: { companyId, date: today, status: { in: ['PRESENT', 'LATE'] } },
      }),
      prisma.jobPosting.count({ where: { companyId, status: 'OPEN' } }),
      prisma.candidate.count({ where: { companyId } }),
      prisma.department.findMany({
        where: { companyId },
        select: {
          id: true,
          name: true,
          description: true,
          headEmployeeId: true,
          head: { select: { fullName: true } },
          _count: { select: { employees: true } },
        },
        orderBy: { employees: { _count: 'desc' } },
      }),
    ]);

    const totalEmployees = employees.length;
    const newThisMonth = employees.filter((e) => e.joinDate >= startOfMonth).length;
    const onLeaveCount = employees.filter((e) => e.status === 'ON_LEAVE').length;
    const attendanceRate =
      totalEmployees > 0 ? Math.round((presentToday / totalEmployees) * 100) : 0;

    // Build 6-month headcount growth series ending at current month
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const headcountGrowth: { month: string; count: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const ref = new Date(
        Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i + 1, 0, 23, 59, 59)
      );
      const count = employees.filter((e) => e.joinDate <= ref).length;
      headcountGrowth.push({
        month: monthNames[ref.getUTCMonth()],
        count,
      });
    }

    const byDepartment = departments.slice(0, 6).map((dept) => ({
      id: dept.id,
      name: dept.name,
      count: dept._count.employees,
    }));

    const departmentOptions = departments.map((dept) => ({
      id: dept.id,
      name: dept.name,
      description: dept.description,
      headEmployeeId: dept.headEmployeeId,
      headName: dept.head?.fullName ?? 'Unassigned',
      employeeCount: dept._count.employees,
    }));

    res.json({
      stats: {
        totalEmployees,
        newThisMonth,
        presentToday,
        attendanceRate,
        onLeaveCount,
        pendingLeaveRequests,
        openPositions,
        totalCandidates,
      },
      headcountGrowth,
      byDepartment,
      departments: departmentOptions,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
