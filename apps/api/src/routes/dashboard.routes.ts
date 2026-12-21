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

    const [
      totalEmployees,
      newThisMonth,
      onLeaveCount,
      pendingLeaveRequests,
      presentToday,
      openPositions,
      totalCandidates,
      departments,
      allEmployees,
    ] = await Promise.all([
      prisma.employee.count({ where: { companyId, status: { not: 'INACTIVE' } } }),
      prisma.employee.count({ where: { companyId, joinDate: { gte: startOfMonth } } }),
      prisma.employee.count({ where: { companyId, status: 'ON_LEAVE' } }),
      prisma.leaveRequest.count({ where: { companyId, status: 'PENDING' } }),
      prisma.attendance.count({
        where: { companyId, date: today, status: { in: ['PRESENT', 'LATE'] } },
      }),
      prisma.jobPosting.count({ where: { companyId, status: 'OPEN' } }),
      prisma.candidate.count({ where: { companyId } }),
      prisma.department.findMany({
        where: { companyId },
        include: {
          _count: { select: { employees: true } },
        },
        orderBy: { employees: { _count: 'desc' } },
      }),
      prisma.employee.findMany({
        where: { companyId, status: { not: 'INACTIVE' } },
        select: { joinDate: true },
      }),
    ]);

    const attendanceRate =
      totalEmployees > 0 ? Math.round((presentToday / totalEmployees) * 100) : 0;

    // Build 6-month headcount growth series ending at current month
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const headcountGrowth: { month: string; count: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const ref = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i + 1, 0, 23, 59, 59));
      const count = allEmployees.filter((e) => e.joinDate <= ref).length;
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
    });
  } catch (err) {
    next(err);
  }
});

export default router;
