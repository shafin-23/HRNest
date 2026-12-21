export type UserRole = 'ADMIN' | 'HR_MANAGER' | 'EMPLOYEE';
export type EmployeeStatus = 'ACTIVE' | 'ON_LEAVE' | 'PROBATION' | 'INACTIVE';
export type AttendanceStatus = 'PRESENT' | 'LATE' | 'ABSENT' | 'ON_LEAVE';
export type LeaveType = 'ANNUAL' | 'SICK' | 'CASUAL' | 'UNPAID';
export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type PayrollStatus = 'PENDING' | 'PAID';
export type JobStatus = 'OPEN' | 'CLOSED' | 'DRAFT';
export type CandidateStage = 'APPLIED' | 'SCREENING' | 'INTERVIEW' | 'OFFER' | 'HIRED' | 'REJECTED';
export type AnnouncementPriority = 'INFO' | 'EVENT' | 'URGENT';

export interface Company {
  id: string;
  name: string;
  industry: string;
  workWeek: string;
  currency: string;
}

export interface AuthUser {
  id: string;
  companyId: string;
  email: string;
  fullName: string;
  role: UserRole;
  roleTitle?: string;
  employeeId: string | null;
}

export interface DepartmentItem {
  id: string;
  name: string;
  description?: string | null;
  headEmployeeId?: string | null;
  headName: string;
  employeeCount: number;
}

export interface EmployeeItem {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  phone?: string | null;
  departmentId?: string | null;
  department?: { id: string; name: string } | null;
  roleTitle: string;
  status: EmployeeStatus;
  baseSalary: number;
  allowances: number;
  deductions: number;
  joinDate: string;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  date: string;
  checkIn?: string | null;
  checkOut?: string | null;
  workMinutes?: number | null;
  status: AttendanceStatus;
  notes?: string | null;
  employee?: {
    id: string;
    fullName: string;
    roleTitle: string;
    department?: { name: string } | null;
  };
}

export interface LeaveRequestItem {
  id: string;
  employeeId: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  days: number;
  reason?: string | null;
  status: LeaveStatus;
  employee: {
    id: string;
    fullName: string;
    roleTitle: string;
    department?: { name: string } | null;
  };
  reviewedBy?: { id: string; fullName: string } | null;
}

export interface PayrollItem {
  id: string;
  employeeId: string;
  month: number;
  year: number;
  basicSalary: number;
  allowances: number;
  deductions: number;
  netPay: number;
  status: PayrollStatus;
  paidAt?: string | null;
  employee: {
    id: string;
    fullName: string;
    employeeCode: string;
    roleTitle: string;
    department?: { name: string } | null;
  };
}

export interface JobPostingItem {
  id: string;
  title: string;
  departmentId?: string | null;
  department?: { id: string; name: string } | null;
  location: string;
  employmentType: string;
  salaryRange?: string | null;
  description?: string | null;
  status: JobStatus;
  _count?: { candidates: number };
}

export interface CandidateItem {
  id: string;
  jobPostingId: string;
  fullName: string;
  email: string;
  phone?: string | null;
  resumeUrl?: string | null;
  stage: CandidateStage;
  interviewDate?: string | null;
  notes?: string | null;
  jobPosting: { id: string; title: string };
}

export interface AuditLogItem {
  id: string;
  action: string;
  entity: string;
  entityId?: string | null;
  details?: Record<string, unknown> | null;
  createdAt: string;
  user?: { fullName: string; email: string } | null;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  content: string;
  priority: AnnouncementPriority;
  pinned: boolean;
  createdAt: string;
  author?: { id: string; fullName: string; role: UserRole } | null;
}

export interface OrgChartMember {
  id: string;
  fullName: string;
  roleTitle: string;
  employeeCode: string;
  status: EmployeeStatus;
  email?: string;
}

export interface OrgChartDepartment {
  id: string;
  name: string;
  description?: string | null;
  head: OrgChartMember | null;
  members: OrgChartMember[];
  totalCount: number;
}

export interface OrgChartResponse {
  company: { id: string; name: string; industry: string } | null;
  totalEmployees: number;
  departments: OrgChartDepartment[];
  unassignedEmployees: OrgChartMember[];
}

export interface MonthlyAttendanceRow {
  employee: {
    id: string;
    fullName: string;
    employeeCode: string;
    roleTitle: string;
    department?: { name: string } | null;
  };
  days: Record<number, { status: AttendanceStatus; workMinutes: number | null }>;
  totals: { present: number; late: number; onLeave: number; absent: number };
}

export interface MonthlyAttendanceResponse {
  month: number;
  year: number;
  daysInMonth: number;
  matrix: MonthlyAttendanceRow[];
}

export interface AnalyticsResponse {
  companyName: string;
  generatedAt: string;
  overview: {
    totalEmployees: number;
    departmentCount: number;
    monthlyPayrollBurn: number;
    averageSalary: number;
    avgAttendanceRate: number;
    openJobs: number;
    totalCandidates: number;
  };
  payrollByDepartment: {
    department: string;
    totalNetPay: number;
    employeeCount: number;
    avgSalary: number;
  }[];
  attendanceTrend: {
    date: string;
    label: string;
    present: number;
    late: number;
    onLeave: number;
    absent: number;
    rate: number;
  }[];
  leaveDistribution: {
    type: LeaveType;
    count: number;
    totalDays: number;
  }[];
  statusBreakdown: {
    status: EmployeeStatus;
    count: number;
  }[];
  recruitmentFunnel: {
    stage: CandidateStage;
    count: number;
  }[];
}

export type OnboardingCategory = 'WELCOME' | 'DOCUMENT' | 'DEPARTMENT_MANAGER' | 'EQUIPMENT';
export type SettlementStatus = 'PENDING' | 'IN_PROGRESS' | 'SETTLED';
export type NotificationType =
  | 'LEAVE'
  | 'EMPLOYEE'
  | 'PAYROLL'
  | 'ANNOUNCEMENT'
  | 'LIFECYCLE'
  | 'DOCUMENT'
  | 'PERFORMANCE';
export type DocumentCategory = 'CV_RESUME' | 'NID_PASSPORT' | 'CONTRACT' | 'CERTIFICATE' | 'OTHER';
export type GoalStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'AT_RISK';
export type ReviewStatus = 'DRAFT' | 'SUBMITTED' | 'ACKNOWLEDGED';
export type CalendarEventType = 'HOLIDAY' | 'COMPANY_EVENT' | 'MEETING' | 'DEADLINE';

export interface OnboardingTaskItem {
  id: string;
  employeeId: string;
  title: string;
  category: OnboardingCategory;
  assignedTo?: string | null;
  equipmentItem?: string | null;
  completed: boolean;
  completedAt?: string | null;
  dueDate?: string | null;
  notes?: string | null;
}

export interface OnboardingPlan {
  employee: {
    id: string;
    fullName: string;
    employeeCode: string;
    roleTitle: string;
    status: EmployeeStatus;
    joinDate: string;
    department?: {
      id: string;
      name: string;
      head?: { fullName: string } | null;
    } | null;
  };
  tasks: OnboardingTaskItem[];
  completedCount: number;
  totalCount: number;
  progressPct: number;
}

export interface OffboardingAsset {
  id: string;
  label: string;
  returned: boolean;
}

export interface OffboardingCaseItem {
  id: string;
  employeeId: string;
  reason: string;
  resignationDate: string;
  lastWorkingDay: string;
  exitInterviewDone: boolean;
  exitInterviewNotes?: string | null;
  assetsChecklist: OffboardingAsset[];
  settlementStatus: SettlementStatus;
  settlementAmount?: number | null;
  accountDeactivated: boolean;
  deactivatedAt?: string | null;
  employee: {
    id: string;
    fullName: string;
    employeeCode: string;
    roleTitle: string;
    email?: string;
    status: EmployeeStatus;
    department?: { name: string } | null;
  };
}

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationPreferences {
  leaveUpdates: boolean;
  newEmployee: boolean;
  payrollProcessed: boolean;
  announcements: boolean;
  documentExpiry: boolean;
  performanceReviews: boolean;
}

export interface EmployeeDocumentItem {
  id: string;
  employeeId: string;
  title: string;
  category: DocumentCategory;
  fileName: string;
  mimeType: string;
  fileSize: number;
  expiresAt?: string | null;
  hrOnly: boolean;
  notes?: string | null;
  createdAt: string;
  expiryState: 'NONE' | 'VALID' | 'EXPIRING_SOON' | 'EXPIRED';
  daysUntilExpiry: number | null;
  employee: {
    id: string;
    fullName: string;
    employeeCode: string;
    department?: { name: string } | null;
  };
  uploadedBy?: { fullName: string } | null;
}

export interface PerformanceGoalItem {
  id: string;
  employeeId: string;
  title: string;
  description?: string | null;
  quarter: string;
  progress: number;
  status: GoalStatus;
  dueDate?: string | null;
  employee: {
    id: string;
    fullName: string;
    roleTitle: string;
    department?: { name: string } | null;
  };
}

export interface PerformanceReviewItem {
  id: string;
  employeeId: string;
  period: string;
  rating: number;
  strengths?: string | null;
  improvements?: string | null;
  comments?: string | null;
  status: ReviewStatus;
  createdAt: string;
  employee: {
    id: string;
    fullName: string;
    roleTitle: string;
    department?: { name: string } | null;
  };
  reviewer?: { fullName: string } | null;
}

export interface CalendarFeedItem {
  id: string;
  source: 'EVENT' | 'LEAVE' | 'INTERVIEW';
  kind: CalendarEventType | 'LEAVE' | 'INTERVIEW';
  title: string;
  description?: string | null;
  location?: string | null;
  startDate: string;
  endDate: string;
  deletable: boolean;
}
