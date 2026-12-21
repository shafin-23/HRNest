import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function ensureAnnouncementsAndAttendanceHistory(companyId: string) {
  const adminUser = await prisma.user.findFirst({
    where: { companyId, role: 'ADMIN' },
    select: { id: true },
  });

  const existingAnnouncements = await prisma.announcement.count({ where: { companyId } });
  if (existingAnnouncements === 0) {
    await prisma.announcement.createMany({
      data: [
        {
          companyId,
          authorId: adminUser?.id ?? null,
          title: 'Year-End Performance Review & Bonus Schedule',
          content:
            'Self-evaluations close on the 25th of this month. Department heads will finalize ratings before payroll disbursement.',
          priority: 'URGENT',
          pinned: true,
        },
        {
          companyId,
          authorId: adminUser?.id ?? null,
          title: 'Monthly All-Hands Townhall — Thursday 4:00 PM',
          content:
            'Join us in the main auditorium or via Google Meet for Q4 product milestones, new hire spotlights, and Q&A.',
          priority: 'EVENT',
          pinned: true,
        },
        {
          companyId,
          authorId: adminUser?.id ?? null,
          title: 'Updated Hybrid Work & Flexible Shift Guidelines',
          content:
            'Core collaboration hours are 10:00 AM – 4:00 PM (Sun – Thu). Remember to check in via HRNest Attendance each morning.',
          priority: 'INFO',
          pinned: false,
        },
      ],
    });
    console.log('Seeded initial company announcements.');
  }

  // Ensure last 10 workdays of attendance history exist for Monthly Matrix & Analytics charts
  const existingAttCount = await prisma.attendance.count({ where: { companyId } });
  if (existingAttCount <= 15) {
    const employees = await prisma.employee.findMany({
      where: { companyId, status: { not: 'INACTIVE' } },
      select: { id: true },
      orderBy: { employeeCode: 'asc' },
    });
    const now = new Date();
    for (let offset = 1; offset <= 13; offset++) {
      const target = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() - offset));
      const dow = target.getUTCDay();
      // Skip Fri (5) & Sat (6) for Sun–Thu work week
      if (dow === 5 || dow === 6) continue;

      for (let i = 0; i < employees.length; i++) {
        const emp = employees[i];
        const hash = (offset * 7 + i * 13) % 20;
        const status =
          hash === 0
            ? 'ABSENT'
            : hash === 1 || hash === 2
              ? 'ON_LEAVE'
              : hash === 3 || hash === 4
                ? 'LATE'
                : 'PRESENT';

        const checkIn =
          status === 'PRESENT'
            ? new Date(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate(), 8, 50 + (i % 10))
            : status === 'LATE'
              ? new Date(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate(), 9, 25 + (i % 20))
              : null;
        const checkOut =
          checkIn
            ? new Date(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate(), 17, 5 + (i % 15))
            : null;
        const workMinutes =
          checkIn && checkOut ? Math.round((checkOut.getTime() - checkIn.getTime()) / 60000) : null;

        await prisma.attendance.upsert({
          where: { employeeId_date: { employeeId: emp.id, date: target } },
          update: {},
          create: {
            companyId,
            employeeId: emp.id,
            date: target,
            checkIn,
            checkOut,
            workMinutes,
            status,
          },
        });
      }
    }
      console.log('Seeded multi-day attendance history for analytics & monthly matrix.');
    }

  // Seed Enterprise Lifecycle, Notifications, Documents, Performance & Calendar data (idempotent)
  const employeesAll = await prisma.employee.findMany({
    where: { companyId },
    orderBy: { employeeCode: 'asc' },
  });
  const usersAll = await prisma.user.findMany({ where: { companyId } });
  const nowDate = new Date();
  const relDate = (daysOffset: number) =>
    new Date(Date.UTC(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() + daysOffset));

  const findEmp = (namePart: string) =>
    employeesAll.find((e) => e.fullName.toLowerCase().includes(namePart.toLowerCase())) ?? employeesAll[0];

  // 1. Onboarding tasks
  const onboardingCount = await prisma.onboardingTask.count({ where: { companyId } });
  if (onboardingCount === 0 && employeesAll.length > 0) {
    const imran = findEmp('Imran');
    const sadia = findEmp('Sadia');
    const tasksData = [
      ...(imran
        ? [
            {
              companyId,
              employeeId: imran.id,
              title: 'Complete HR Welcome Orientation & Handbook Sign-off',
              category: 'WELCOME' as const,
              assignedTo: 'Sara Rahman (HR)',
              completed: true,
              completedAt: relDate(-12),
              dueDate: relDate(-10),
            },
            {
              companyId,
              employeeId: imran.id,
              title: 'Submit NID Copy, Academic Certificates & Signed Offer',
              category: 'DOCUMENT' as const,
              assignedTo: 'Imran Hossain',
              completed: true,
              completedAt: relDate(-9),
              dueDate: relDate(-7),
            },
            {
              companyId,
              employeeId: imran.id,
              title: 'Assign Engineering Team & Reporting Manager (Anika Chowdhury)',
              category: 'DEPARTMENT_MANAGER' as const,
              assignedTo: 'Anika Chowdhury',
              completed: true,
              completedAt: relDate(-8),
              dueDate: relDate(-6),
            },
            {
              companyId,
              employeeId: imran.id,
              title: 'Provision MacBook Pro 14", Office Access Card & QA Test Devices',
              category: 'EQUIPMENT' as const,
              assignedTo: 'IT Operations',
              equipmentItem: 'MacBook Pro M3 + ID Badge #EMP-007',
              completed: false,
              dueDate: relDate(2),
            },
          ]
        : []),
      ...(sadia && sadia.id !== imran?.id
        ? [
            {
              companyId,
              employeeId: sadia.id,
              title: 'New Hire Welcome Kit & Workspace Introduction',
              category: 'WELCOME' as const,
              assignedTo: 'Mim Akter (HR)',
              completed: true,
              completedAt: relDate(-3),
              dueDate: relDate(-2),
            },
            {
              companyId,
              employeeId: sadia.id,
              title: 'Upload NID, Bank Details & Signed Employment Contract',
              category: 'DOCUMENT' as const,
              assignedTo: 'Sadia Afrin',
              completed: false,
              dueDate: relDate(3),
            },
            {
              companyId,
              employeeId: sadia.id,
              title: 'Assign Operations Department & Manager (Tanvir Ahmed)',
              category: 'DEPARTMENT_MANAGER' as const,
              assignedTo: 'Tanvir Ahmed',
              completed: true,
              completedAt: relDate(-2),
              dueDate: relDate(-1),
            },
            {
              companyId,
              employeeId: sadia.id,
              title: 'Assign ThinkPad Laptop & Corporate Email Account',
              category: 'EQUIPMENT' as const,
              assignedTo: 'IT Operations',
              equipmentItem: 'Lenovo ThinkPad X1 + Workspace Email',
              completed: false,
              dueDate: relDate(4),
            },
          ]
        : []),
    ];
    if (tasksData.length > 0) {
      await prisma.onboardingTask.createMany({ data: tasksData });
      console.log('Seeded onboarding checklist tasks.');
    }
  }

  // 2. Offboarding case
  const offboardingCount = await prisma.offboardingCase.count({ where: { companyId } });
  if (offboardingCount === 0 && employeesAll.length > 0) {
    const nabil = findEmp('Nabil');
    if (nabil) {
      await prisma.offboardingCase.create({
        data: {
          companyId,
          employeeId: nabil.id,
          reason: 'Relocating abroad for higher studies',
          resignationDate: relDate(-14),
          lastWorkingDay: relDate(12),
          exitInterviewDone: true,
          exitInterviewNotes: 'Positive team experience; suggested structured sales mentorship.',
          assetsChecklist: [
            { id: 'laptop', label: 'Company Laptop & Charger', returned: true },
            { id: 'badge', label: 'Office ID & Access Card', returned: true },
            { id: 'sim', label: 'Corporate SIM / Mobile', returned: false },
            { id: 'email', label: 'Workspace & CRM Access Revocation', returned: false },
          ],
          settlementStatus: 'IN_PROGRESS',
          settlementAmount: 72500,
          accountDeactivated: false,
        },
      });
      console.log('Seeded sample offboarding case.');
    }
  }

  // 3. Employee Documents (including upcoming expiry alert)
  const docCount = await prisma.employeeDocument.count({ where: { companyId } });
  if (docCount === 0 && employeesAll.length > 0) {
    const anika = findEmp('Anika');
    const rafi = findEmp('Rafi');
    const nusrat = findEmp('Nusrat');
    const sampleTextBase64 = (text: string) =>
      `data:text/plain;base64,${Buffer.from(text, 'utf-8').toString('base64')}`;

    const docs = [
      anika && {
        companyId,
        employeeId: anika.id,
        uploadedById: adminUser?.id ?? null,
        title: 'Anika Chowdhury — Signed Employment Contract',
        category: 'CONTRACT' as const,
        fileName: 'anika-employment-contract.txt',
        mimeType: 'text/plain',
        fileSize: 1840,
        fileData: sampleTextBase64('HRNest Employment Agreement\nEmployee: Anika Chowdhury\nRole: Senior Engineer\nCompany: Acme Ltd.\nStatus: Signed & Verified'),
        expiresAt: relDate(18), // triggers 30-day expiry alert!
        hrOnly: true,
        notes: 'Annual contract renewal due next month',
      },
      anika && {
        companyId,
        employeeId: anika.id,
        uploadedById: adminUser?.id ?? null,
        title: 'Senior Engineer CV / Resume',
        category: 'CV_RESUME' as const,
        fileName: 'anika-chowdhury-cv.txt',
        mimeType: 'text/plain',
        fileSize: 2150,
        fileData: sampleTextBase64('Curriculum Vitae — Anika Chowdhury\nSenior Software Engineer | TypeScript, React, Node.js, PostgreSQL'),
        expiresAt: null,
        hrOnly: false,
        notes: 'Updated portfolio resume',
      },
      rafi && {
        companyId,
        employeeId: rafi.id,
        uploadedById: adminUser?.id ?? null,
        title: 'Rafi Hasan — National ID & Passport Copy',
        category: 'NID_PASSPORT' as const,
        fileName: 'rafi-passport-verification.txt',
        mimeType: 'text/plain',
        fileSize: 960,
        fileData: sampleTextBase64('Identity Verification Record\nEmployee: Rafi Hasan\nDocument: Passport Copy\nVerified by HR'),
        expiresAt: relDate(12), // triggers 30-day expiry alert!
        hrOnly: true,
        notes: 'Passport expires soon — remind for renewal',
      },
      nusrat && {
        companyId,
        employeeId: nusrat.id,
        uploadedById: adminUser?.id ?? null,
        title: 'Google UX Design Professional Certificate',
        category: 'CERTIFICATE' as const,
        fileName: 'nusrat-ux-certificate.txt',
        mimeType: 'text/plain',
        fileSize: 1120,
        fileData: sampleTextBase64('Certificate of Completion\nAwarded to: Nusrat Jahan\nProgram: UX Design Specialization'),
        expiresAt: null,
        hrOnly: false,
        notes: 'Verified credential',
      },
    ].filter(Boolean) as Array<{
      companyId: string;
      employeeId: string;
      uploadedById: string | null;
      title: string;
      category: 'CONTRACT' | 'CV_RESUME' | 'NID_PASSPORT' | 'CERTIFICATE';
      fileName: string;
      mimeType: string;
      fileSize: number;
      fileData: string;
      expiresAt: Date | null;
      hrOnly: boolean;
      notes: string;
    }>;

    if (docs.length > 0) {
      await prisma.employeeDocument.createMany({ data: docs });
      console.log('Seeded employee documents vault.');
    }
  }

  // 4. Performance Goals & Reviews
  const goalCount = await prisma.performanceGoal.count({ where: { companyId } });
  if (goalCount === 0 && employeesAll.length > 0) {
    const anika = findEmp('Anika');
    const rafi = findEmp('Rafi');
    const nusrat = findEmp('Nusrat');
    const tanvir = findEmp('Tanvir');
    const quarter = `Q${Math.floor(nowDate.getMonth() / 3) + 1} ${nowDate.getFullYear()}`;

    await prisma.performanceGoal.createMany({
      data: [
        anika && {
          companyId,
          employeeId: anika.id,
          title: 'Reduce Core API p95 Latency Below 120ms',
          description: 'Optimize Prisma queries, add composite PostgreSQL indexes, and tune caching.',
          quarter,
          progress: 85,
          status: 'IN_PROGRESS' as const,
          dueDate: relDate(14),
        },
        rafi && {
          companyId,
          employeeId: rafi.id,
          title: 'Close 12 New Mid-Market Enterprise Accounts',
          description: 'Expand Dhaka & Chattogram B2B pipeline with outbound demos.',
          quarter,
          progress: 100,
          status: 'COMPLETED' as const,
          dueDate: relDate(-2),
        },
        nusrat && {
          companyId,
          employeeId: nusrat.id,
          title: 'Launch HRNest 2.0 Responsive Design System',
          description: 'Ship dark-mode tokens, mobile drawer patterns, and accessible components.',
          quarter,
          progress: 70,
          status: 'IN_PROGRESS' as const,
          dueDate: relDate(10),
        },
        tanvir && {
          companyId,
          employeeId: tanvir.id,
          title: 'Cut Employee Onboarding Turnaround to Under 48 Hours',
          description: 'Streamline IT equipment provisioning and HR documentation checklist.',
          quarter,
          progress: 45,
          status: 'AT_RISK' as const,
          dueDate: relDate(7),
        },
      ].filter(Boolean) as any,
    });

    await prisma.performanceReview.createMany({
      data: [
        anika && {
          companyId,
          employeeId: anika.id,
          reviewerId: adminUser?.id ?? null,
          period: quarter,
          rating: 5,
          strengths: 'Outstanding architecture ownership, mentors junior engineers, ships zero-regression releases.',
          improvements: 'Delegate routine code reviews more often to free time for roadmap planning.',
          comments: 'Strongly recommended for Principal Engineer track.',
          status: 'SUBMITTED' as const,
        },
        rafi && {
          companyId,
          employeeId: rafi.id,
          reviewerId: adminUser?.id ?? null,
          period: quarter,
          rating: 4,
          strengths: 'Exceeded quarterly ARR target by 18% with high customer retention.',
          improvements: 'Keep CRM deal notes updated weekly for leadership forecasting.',
          comments: 'Consistent top performer in Sales.',
          status: 'ACKNOWLEDGED' as const,
        },
        nusrat && {
          companyId,
          employeeId: nusrat.id,
          reviewerId: adminUser?.id ?? null,
          period: quarter,
          rating: 5,
          strengths: 'Crafted clean, responsive UI workflows that cut user support tickets in half.',
          improvements: 'Run more structured usability tests with mobile-first HR users.',
          comments: 'Exceptional visual polish and cross-team collaboration.',
          status: 'SUBMITTED' as const,
        },
      ].filter(Boolean) as any,
    });
    console.log('Seeded performance goals and reviews.');
  }

  // 5. Company Calendar Events
  const eventCount = await prisma.calendarEvent.count({ where: { companyId } });
  if (eventCount === 0) {
    await prisma.calendarEvent.createMany({
      data: [
        {
          companyId,
          createdById: adminUser?.id ?? null,
          title: 'All-Hands Company Townhall',
          description: 'Quarterly roadmap review, new joiner introductions, and live Q&A.',
          eventType: 'COMPANY_EVENT',
          startDate: relDate(2),
          endDate: relDate(2),
          location: 'Main Auditorium / Google Meet',
        },
        {
          companyId,
          createdById: adminUser?.id ?? null,
          title: 'Monthly Payroll Cut-off & Tax Audit',
          description: 'Finalize attendance adjustments, allowances, and deductions before disbursement.',
          eventType: 'DEADLINE',
          startDate: relDate(5),
          endDate: relDate(5),
          location: 'Finance & HR',
        },
        {
          companyId,
          createdById: adminUser?.id ?? null,
          title: 'Public Holiday — Office Closed',
          description: 'Paid company-wide holiday for all full-time and probation staff.',
          eventType: 'HOLIDAY',
          startDate: relDate(8),
          endDate: relDate(8),
          location: 'All Offices',
        },
        {
          companyId,
          createdById: adminUser?.id ?? null,
          title: 'Engineering & Design Sprint Demo',
          description: 'Live showcase of shipped features and Q1 technical priorities.',
          eventType: 'MEETING',
          startDate: relDate(4),
          endDate: relDate(4),
          location: 'Conference Room B',
        },
      ],
    });
    console.log('Seeded company calendar events.');
  }

  // 6. Notifications Feed
  const notifCount = await prisma.notification.count({ where: { companyId } });
  if (notifCount === 0 && usersAll.length > 0) {
    const notifs = usersAll.flatMap((u) => [
      {
        companyId,
        userId: u.id,
        type: 'PAYROLL' as const,
        title: 'Monthly Payroll Processed',
        message: 'Current cycle salaries have been processed and BDT payslips are ready.',
        link: '/payroll',
        isRead: false,
      },
      {
        companyId,
        userId: u.id,
        type: 'ANNOUNCEMENT' as const,
        title: 'New Company Announcement',
        message: 'Year-End Performance Review & Bonus Schedule has been pinned on the notice board.',
        link: '/',
        isRead: false,
      },
      {
        companyId,
        userId: u.id,
        type: 'EMPLOYEE' as const,
        title: 'New Employee Joined',
        message: 'Sadia Afrin joined Operations as Operations Analyst. Onboarding checklist created.',
        link: '/lifecycle',
        isRead: false,
      },
      {
        companyId,
        userId: u.id,
        type: 'DOCUMENT' as const,
        title: 'Document Expiry Reminder',
        message: '2 employee documents (Contract & Passport) expire within the next 30 days.',
        link: '/documents',
        isRead: true,
      },
    ]);
    await prisma.notification.createMany({ data: notifs });
    console.log('Seeded notification center items.');
  }
}

async function main() {
  console.log('Seeding HRNest database...');

  const existingCompany = await prisma.company.findFirst({
    where: { name: 'Acme Ltd.' },
  });

  if (existingCompany) {
    await ensureAnnouncementsAndAttendanceHistory(existingCompany.id);
    console.log('Acme Ltd. workspace already exists. Ensured latest seed data.');
    return;
  }

  const company = await prisma.company.create({
    data: {
      name: 'Acme Ltd.',
      industry: 'Software',
      workWeek: 'Sun – Thu',
      currency: 'BDT',
    },
  });

  const passwordHash = await bcrypt.hash('password123', 10);

  const saraUser = await prisma.user.create({
    data: {
      companyId: company.id,
      email: 'sara@acme.com',
      passwordHash,
      fullName: 'Sara Rahman',
      role: 'ADMIN',
    },
  });

  const hrManagerUser = await prisma.user.create({
    data: {
      companyId: company.id,
      email: 'mim@acme.com',
      passwordHash,
      fullName: 'Mim Akter',
      role: 'HR_MANAGER',
    },
  });

  const empUser = await prisma.user.create({
    data: {
      companyId: company.id,
      email: 'anika@acme.com',
      passwordHash,
      fullName: 'Anika Chowdhury',
      role: 'EMPLOYEE',
    },
  });

  // Create 6 Departments matching the design
  const deptNames = [
    { name: 'Engineering', description: 'Product engineering, QA, and platform infrastructure' },
    { name: 'Sales', description: 'Enterprise sales, account management, and growth' },
    { name: 'Operations', description: 'Business operations, logistics, and vendor management' },
    { name: 'Design', description: 'Product design, brand, and UX research' },
    { name: 'HR', description: 'People operations, recruitment, and workplace culture' },
    { name: 'Finance', description: 'Accounting, payroll compliance, and financial planning' },
  ];

  const departments: Record<string, string> = {};
  for (const d of deptNames) {
    const created = await prisma.department.create({
      data: { companyId: company.id, name: d.name, description: d.description },
    });
    departments[d.name] = created.id;
  }

  const now = new Date();
  const monthsAgo = (m: number) => new Date(Date.UTC(now.getFullYear(), now.getMonth() - m, 10));

  const employeeSeeds = [
    {
      code: 'EMP-001',
      fullName: 'Sara Rahman',
      email: 'sara@acme.com',
      phone: '+880 1711-000101',
      dept: 'HR',
      roleTitle: 'HR Admin',
      status: 'ACTIVE' as const,
      baseSalary: 92000,
      allowances: 14000,
      deductions: 8000,
      joinDate: monthsAgo(8),
      userId: saraUser.id,
    },
    {
      code: 'EMP-002',
      fullName: 'Anika Chowdhury',
      email: 'anika@acme.com',
      phone: '+880 1711-000102',
      dept: 'Engineering',
      roleTitle: 'Senior Engineer',
      status: 'ACTIVE' as const,
      baseSalary: 95000,
      allowances: 15000,
      deductions: 8500,
      joinDate: monthsAgo(7),
      userId: empUser.id,
      headOf: 'Engineering',
    },
    {
      code: 'EMP-003',
      fullName: 'Rafi Hasan',
      email: 'rafi@acme.com',
      phone: '+880 1711-000103',
      dept: 'Sales',
      roleTitle: 'Account Manager',
      status: 'ACTIVE' as const,
      baseSalary: 70000,
      allowances: 12000,
      deductions: 6200,
      joinDate: monthsAgo(6),
      headOf: 'Sales',
    },
    {
      code: 'EMP-004',
      fullName: 'Nusrat Jahan',
      email: 'nusrat@acme.com',
      phone: '+880 1711-000104',
      dept: 'Design',
      roleTitle: 'Product Designer',
      status: 'ON_LEAVE' as const,
      baseSalary: 80000,
      allowances: 10000,
      deductions: 7000,
      joinDate: monthsAgo(5),
      headOf: 'Design',
    },
    {
      code: 'EMP-005',
      fullName: 'Tanvir Ahmed',
      email: 'tanvir@acme.com',
      phone: '+880 1711-000105',
      dept: 'Operations',
      roleTitle: 'Ops Lead',
      status: 'ACTIVE' as const,
      baseSalary: 65000,
      allowances: 9000,
      deductions: 5600,
      joinDate: monthsAgo(5),
      headOf: 'Operations',
    },
    {
      code: 'EMP-006',
      fullName: 'Mim Akter',
      email: 'mim@acme.com',
      phone: '+880 1711-000106',
      dept: 'HR',
      roleTitle: 'HR Executive',
      status: 'ACTIVE' as const,
      baseSalary: 55000,
      allowances: 8000,
      deductions: 4800,
      joinDate: monthsAgo(4),
      userId: hrManagerUser.id,
      headOf: 'HR',
    },
    {
      code: 'EMP-007',
      fullName: 'Imran Hossain',
      email: 'imran@acme.com',
      phone: '+880 1711-000107',
      dept: 'Engineering',
      roleTitle: 'QA Engineer',
      status: 'PROBATION' as const,
      baseSalary: 52000,
      allowances: 7000,
      deductions: 4200,
      joinDate: monthsAgo(1),
    },
    {
      code: 'EMP-008',
      fullName: 'Kabir Islam',
      email: 'kabir@acme.com',
      phone: '+880 1711-000108',
      dept: 'Finance',
      roleTitle: 'Finance Lead',
      status: 'ACTIVE' as const,
      baseSalary: 88000,
      allowances: 12000,
      deductions: 7500,
      joinDate: monthsAgo(4),
      headOf: 'Finance',
    },
    {
      code: 'EMP-009',
      fullName: 'Fahim Reza',
      email: 'fahim@acme.com',
      phone: '+880 1711-000109',
      dept: 'Engineering',
      roleTitle: 'Backend Developer',
      status: 'ACTIVE' as const,
      baseSalary: 78000,
      allowances: 10000,
      deductions: 6500,
      joinDate: monthsAgo(3),
    },
    {
      code: 'EMP-010',
      fullName: 'Samira Karim',
      email: 'samira@acme.com',
      phone: '+880 1711-000110',
      dept: 'Engineering',
      roleTitle: 'Frontend Engineer',
      status: 'ACTIVE' as const,
      baseSalary: 74000,
      allowances: 9500,
      deductions: 6000,
      joinDate: monthsAgo(2),
    },
    {
      code: 'EMP-011',
      fullName: 'Nabil Mahmud',
      email: 'nabil@acme.com',
      phone: '+880 1711-000111',
      dept: 'Sales',
      roleTitle: 'Sales Executive',
      status: 'ACTIVE' as const,
      baseSalary: 54000,
      allowances: 8500,
      deductions: 4500,
      joinDate: monthsAgo(2),
    },
    {
      code: 'EMP-012',
      fullName: 'Sadia Afrin',
      email: 'sadia@acme.com',
      phone: '+880 1711-000112',
      dept: 'Operations',
      roleTitle: 'Operations Analyst',
      status: 'ACTIVE' as const,
      baseSalary: 58000,
      allowances: 7500,
      deductions: 4900,
      joinDate: monthsAgo(0),
    },
  ];

  const employeesByName: Record<string, string> = {};
  for (const e of employeeSeeds) {
    const emp = await prisma.employee.create({
      data: {
        companyId: company.id,
        userId: e.userId ?? null,
        employeeCode: e.code,
        fullName: e.fullName,
        email: e.email,
        phone: e.phone,
        departmentId: departments[e.dept],
        roleTitle: e.roleTitle,
        status: e.status,
        baseSalary: e.baseSalary,
        allowances: e.allowances,
        deductions: e.deductions,
        joinDate: e.joinDate,
      },
    });
    employeesByName[e.fullName] = emp.id;

    if (e.headOf) {
      await prisma.department.update({
        where: { id: departments[e.headOf] },
        data: { headEmployeeId: emp.id },
      });
    }
  }

  // Attendance for today
  const todayUtc = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const atTime = (hours: number, minutes: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0);

  const attendanceSeeds = [
    { name: 'Sara Rahman', checkIn: atTime(9, 2), checkOut: null, workMinutes: null, status: 'PRESENT' as const },
    { name: 'Anika Chowdhury', checkIn: atTime(8, 55), checkOut: null, workMinutes: null, status: 'PRESENT' as const },
    { name: 'Rafi Hasan', checkIn: atTime(9, 31), checkOut: null, workMinutes: null, status: 'LATE' as const },
    { name: 'Nusrat Jahan', checkIn: null, checkOut: null, workMinutes: null, status: 'ON_LEAVE' as const },
    { name: 'Tanvir Ahmed', checkIn: atTime(8, 48), checkOut: atTime(17, 5), workMinutes: 497, status: 'PRESENT' as const },
    { name: 'Mim Akter', checkIn: atTime(9, 2), checkOut: atTime(17, 0), workMinutes: 478, status: 'PRESENT' as const },
    { name: 'Kabir Islam', checkIn: atTime(8, 50), checkOut: atTime(17, 10), workMinutes: 500, status: 'PRESENT' as const },
    { name: 'Fahim Reza', checkIn: atTime(9, 4), checkOut: null, workMinutes: null, status: 'PRESENT' as const },
    { name: 'Samira Karim', checkIn: atTime(8, 58), checkOut: null, workMinutes: null, status: 'PRESENT' as const },
    { name: 'Nabil Mahmud', checkIn: atTime(9, 24), checkOut: null, workMinutes: null, status: 'LATE' as const },
    { name: 'Sadia Afrin', checkIn: atTime(8, 52), checkOut: null, workMinutes: null, status: 'PRESENT' as const },
  ];

  for (const a of attendanceSeeds) {
    await prisma.attendance.create({
      data: {
        companyId: company.id,
        employeeId: employeesByName[a.name],
        date: todayUtc,
        checkIn: a.checkIn,
        checkOut: a.checkOut,
        workMinutes: a.workMinutes,
        status: a.status,
      },
    });
  }

  // Leave Requests
  const addDays = (d: number) =>
    new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + d));

  await prisma.leaveRequest.createMany({
    data: [
      {
        companyId: company.id,
        employeeId: employeesByName['Nusrat Jahan'],
        leaveType: 'ANNUAL',
        startDate: addDays(3),
        endDate: addDays(7),
        days: 5,
        reason: 'Family vacation',
        status: 'PENDING',
      },
      {
        companyId: company.id,
        employeeId: employeesByName['Rafi Hasan'],
        leaveType: 'SICK',
        startDate: addDays(1),
        endDate: addDays(1),
        days: 1,
        reason: 'Medical checkup',
        status: 'PENDING',
      },
      {
        companyId: company.id,
        employeeId: employeesByName['Imran Hossain'],
        leaveType: 'CASUAL',
        startDate: addDays(9),
        endDate: addDays(10),
        days: 2,
        reason: 'Personal work',
        status: 'PENDING',
      },
      {
        companyId: company.id,
        employeeId: employeesByName['Tanvir Ahmed'],
        leaveType: 'ANNUAL',
        startDate: addDays(-6),
        endDate: addDays(-4),
        days: 3,
        reason: 'Short trip',
        status: 'APPROVED',
        reviewedById: saraUser.id,
        reviewedAt: addDays(-7),
      },
      {
        companyId: company.id,
        employeeId: employeesByName['Fahim Reza'],
        leaveType: 'SICK',
        startDate: addDays(-10),
        endDate: addDays(-9),
        days: 2,
        reason: 'Fever',
        status: 'APPROVED',
        reviewedById: saraUser.id,
        reviewedAt: addDays(-10),
      },
      {
        companyId: company.id,
        employeeId: employeesByName['Nabil Mahmud'],
        leaveType: 'CASUAL',
        startDate: addDays(-3),
        endDate: addDays(-2),
        days: 2,
        reason: 'Event attendance',
        status: 'REJECTED',
        reviewedById: saraUser.id,
        reviewedAt: addDays(-4),
      },
    ],
  });

  // Payroll for current month
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();

  const payrollPendingNames = new Set(['Nusrat Jahan', 'Tanvir Ahmed']);
  for (const e of employeeSeeds) {
    const netPay = e.baseSalary + e.allowances - e.deductions;
    const isPending = payrollPendingNames.has(e.fullName);
    await prisma.payroll.create({
      data: {
        companyId: company.id,
        employeeId: employeesByName[e.fullName],
        month: currentMonth,
        year: currentYear,
        basicSalary: e.baseSalary,
        allowances: e.allowances,
        deductions: e.deductions,
        netPay,
        status: isPending ? 'PENDING' : 'PAID',
        paidAt: isPending ? null : now,
      },
    });
  }

  // Job Postings & Candidates
  const jobFrontend = await prisma.jobPosting.create({
    data: {
      companyId: company.id,
      departmentId: departments['Engineering'],
      title: 'Frontend Engineer',
      location: 'Dhaka, Bangladesh (Hybrid)',
      employmentType: 'Full-time',
      salaryRange: '৳ 75,000 – ৳ 1,10,000',
      description: 'Build responsive, accessible React & TypeScript applications.',
      status: 'OPEN',
    },
  });

  const jobBackend = await prisma.jobPosting.create({
    data: {
      companyId: company.id,
      departmentId: departments['Engineering'],
      title: 'Backend Engineer',
      location: 'Dhaka, Bangladesh (Hybrid)',
      employmentType: 'Full-time',
      salaryRange: '৳ 80,000 – ৳ 1,20,000',
      description: 'Design scalable Node.js, Express, and PostgreSQL APIs.',
      status: 'OPEN',
    },
  });

  const jobDesigner = await prisma.jobPosting.create({
    data: {
      companyId: company.id,
      departmentId: departments['Design'],
      title: 'Product Designer',
      location: 'Remote / Dhaka',
      employmentType: 'Full-time',
      salaryRange: '৳ 70,000 – ৳ 95,000',
      description: 'Own end-to-end UX flows and design systems.',
      status: 'OPEN',
    },
  });

  const jobSales = await prisma.jobPosting.create({
    data: {
      companyId: company.id,
      departmentId: departments['Sales'],
      title: 'Sales Executive',
      location: 'Dhaka, Bangladesh (On-site)',
      employmentType: 'Full-time',
      salaryRange: '৳ 45,000 – ৳ 65,000',
      description: 'Expand B2B client pipeline and manage enterprise demos.',
      status: 'OPEN',
    },
  });

  const jobHr = await prisma.jobPosting.create({
    data: {
      companyId: company.id,
      departmentId: departments['HR'],
      title: 'HR Executive',
      location: 'Dhaka, Bangladesh (On-site)',
      employmentType: 'Full-time',
      salaryRange: '৳ 45,000 – ৳ 60,000',
      description: 'Coordinate onboarding, employee engagement, and recruitment.',
      status: 'OPEN',
    },
  });

  await prisma.candidate.createMany({
    data: [
      {
        companyId: company.id,
        jobPostingId: jobFrontend.id,
        fullName: 'Farhan Kabir',
        email: 'farhan.kabir@example.com',
        phone: '+880 1712-112233',
        stage: 'APPLIED',
        notes: 'Strong React + TypeScript portfolio',
      },
      {
        companyId: company.id,
        jobPostingId: jobSales.id,
        fullName: 'Lamia Sultana',
        email: 'lamia.sultana@example.com',
        phone: '+880 1712-223344',
        stage: 'APPLIED',
        notes: '3 years B2B SaaS sales experience',
      },
      {
        companyId: company.id,
        jobPostingId: jobFrontend.id,
        fullName: 'Sajid Rahman',
        email: 'sajid.rahman@example.com',
        phone: '+880 1712-334455',
        stage: 'SCREENING',
        notes: 'Passed initial phone screening',
      },
      {
        companyId: company.id,
        jobPostingId: jobDesigner.id,
        fullName: 'Tania Islam',
        email: 'tania.islam@example.com',
        phone: '+880 1712-445566',
        stage: 'INTERVIEW',
        interviewDate: addDays(2),
        notes: 'Portfolio review scheduled with Design Lead',
      },
      {
        companyId: company.id,
        jobPostingId: jobBackend.id,
        fullName: 'Omar Faruk',
        email: 'omar.faruk@example.com',
        phone: '+880 1712-556677',
        stage: 'INTERVIEW',
        interviewDate: addDays(3),
        notes: 'System design round upcoming',
      },
      {
        companyId: company.id,
        jobPostingId: jobHr.id,
        fullName: 'Ruma Begum',
        email: 'ruma.begum@example.com',
        phone: '+880 1712-667788',
        stage: 'OFFER',
        notes: 'Offer letter sent, awaiting signature',
      },
    ],
  });

  await prisma.auditLog.createMany({
    data: [
      {
        companyId: company.id,
        userId: saraUser.id,
        action: 'WORKSPACE_INITIALIZED',
        entity: 'company',
        entityId: company.id,
        details: { message: 'Seeded Acme Ltd. workspace with initial HR data' },
      },
      {
        companyId: company.id,
        userId: saraUser.id,
        action: 'PAYROLL_RUN',
        entity: 'payroll',
        details: { month: currentMonth, year: currentYear, paidCount: 10 },
      },
    ],
  });

  await ensureAnnouncementsAndAttendanceHistory(company.id);

  console.log('Seed completed successfully!');
  console.log('Demo Login -> Email: sara@acme.com | Password: password123 (Admin)');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
