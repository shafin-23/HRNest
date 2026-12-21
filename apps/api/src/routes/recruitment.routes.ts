import { CandidateStage, JobStatus } from '@prisma/client';
import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { createAuditLog } from '../lib/audit';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { AppError } from '../utils/errors';

const router = Router();
router.use(authenticate);

const createJobSchema = z.object({
  title: z.string().trim().min(2, 'Job title is required'),
  departmentId: z.string().trim().optional().nullable(),
  location: z.string().trim().default('Dhaka, Bangladesh (Hybrid)'),
  employmentType: z.string().trim().default('Full-time'),
  salaryRange: z.string().trim().optional().nullable(),
  description: z.string().trim().optional().nullable(),
  status: z.nativeEnum(JobStatus).default('OPEN'),
});

const createCandidateSchema = z.object({
  jobPostingId: z.string().min(1, 'Job posting is required'),
  fullName: z.string().trim().min(2, 'Candidate name is required'),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  phone: z.string().trim().optional().nullable(),
  resumeUrl: z.string().trim().optional().nullable(),
  stage: z.nativeEnum(CandidateStage).default('APPLIED'),
  notes: z.string().trim().optional().nullable(),
});

const updateStageSchema = z.object({
  stage: z.nativeEnum(CandidateStage),
  notes: z.string().trim().optional().nullable(),
});

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;
    const weekAgo = new Date(Date.now() - 7 * 86400000);

    const [jobs, candidates] = await Promise.all([
      prisma.jobPosting.findMany({
        where: { companyId },
        include: {
          department: { select: { id: true, name: true } },
          _count: { select: { candidates: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.candidate.findMany({
        where: { companyId },
        include: {
          jobPosting: { select: { id: true, title: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const openJobs = jobs.filter((j) => j.status === 'OPEN').length;
    const newApplicantsThisWeek = candidates.filter((c) => c.createdAt >= weekAgo).length;
    const interviewsScheduled = candidates.filter((c) => c.stage === 'INTERVIEW').length;

    res.json({
      summary: {
        openJobs,
        totalCandidates: candidates.length,
        newApplicantsThisWeek,
        interviewsScheduled,
      },
      jobs,
      candidates,
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/jobs',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const data = createJobSchema.parse(req.body);

      const job = await prisma.jobPosting.create({
        data: {
          companyId,
          title: data.title,
          departmentId: data.departmentId || null,
          location: data.location,
          employmentType: data.employmentType,
          salaryRange: data.salaryRange || null,
          description: data.description || null,
          status: data.status,
        },
        include: {
          department: { select: { id: true, name: true } },
          _count: { select: { candidates: true } },
        },
      });

      await createAuditLog({
        companyId,
        userId: req.user!.id,
        action: 'JOB_POSTED',
        entity: 'job_posting',
        entityId: job.id,
        details: { title: job.title },
        req,
      });

      res.status(201).json(job);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/jobs/:id',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const data = createJobSchema.partial().parse(req.body);

      const id = String(req.params.id);
      const existing = await prisma.jobPosting.findFirst({
        where: { id, companyId },
      });
      if (!existing) {
        throw new AppError('Job posting not found', 404, 'NOT_FOUND');
      }

      const job = await prisma.jobPosting.update({
        where: { id: existing.id },
        data: {
          ...(data.title !== undefined && { title: data.title }),
          ...(data.departmentId !== undefined && { departmentId: data.departmentId || null }),
          ...(data.location !== undefined && { location: data.location }),
          ...(data.employmentType !== undefined && { employmentType: data.employmentType }),
          ...(data.salaryRange !== undefined && { salaryRange: data.salaryRange }),
          ...(data.description !== undefined && { description: data.description }),
          ...(data.status !== undefined && { status: data.status }),
        },
        include: {
          department: { select: { id: true, name: true } },
          _count: { select: { candidates: true } },
        },
      });

      res.json(job);
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/jobs/:id',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const id = String(req.params.id);
      const existing = await prisma.jobPosting.findFirst({
        where: { id, companyId },
      });
      if (!existing) {
        throw new AppError('Job posting not found', 404, 'NOT_FOUND');
      }

      await prisma.jobPosting.delete({ where: { id: existing.id } });
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/candidates',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const data = createCandidateSchema.parse(req.body);

      const job = await prisma.jobPosting.findFirst({
        where: { id: data.jobPostingId, companyId },
      });
      if (!job) {
        throw new AppError('Selected job posting not found', 404, 'NOT_FOUND');
      }

      const candidate = await prisma.candidate.create({
        data: {
          companyId,
          jobPostingId: data.jobPostingId,
          fullName: data.fullName,
          email: data.email,
          phone: data.phone || null,
          resumeUrl: data.resumeUrl || null,
          stage: data.stage,
          notes: data.notes || null,
        },
        include: { jobPosting: { select: { id: true, title: true } } },
      });

      await createAuditLog({
        companyId,
        userId: req.user!.id,
        action: 'CANDIDATE_ADDED',
        entity: 'candidate',
        entityId: candidate.id,
        details: { fullName: candidate.fullName, jobTitle: job.title },
        req,
      });

      res.status(201).json(candidate);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/candidates/:id/stage',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const data = updateStageSchema.parse(req.body);

      const id = String(req.params.id);
      const existing = await prisma.candidate.findFirst({
        where: { id, companyId },
      });
      if (!existing) {
        throw new AppError('Candidate not found', 404, 'NOT_FOUND');
      }

      const candidate = await prisma.candidate.update({
        where: { id: existing.id },
        data: {
          stage: data.stage,
          ...(data.notes !== undefined && { notes: data.notes }),
          ...(data.stage === 'INTERVIEW' && !existing.interviewDate
            ? { interviewDate: new Date(Date.now() + 2 * 86400000) }
            : {}),
        },
        include: { jobPosting: { select: { id: true, title: true } } },
      });

      await createAuditLog({
        companyId,
        userId: req.user!.id,
        action: 'CANDIDATE_STAGE_UPDATED',
        entity: 'candidate',
        entityId: candidate.id,
        details: { fullName: candidate.fullName, stage: candidate.stage },
        req,
      });

      res.json(candidate);
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/candidates/:id',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const id = String(req.params.id);
      const existing = await prisma.candidate.findFirst({
        where: { id, companyId },
      });
      if (!existing) {
        throw new AppError('Candidate not found', 404, 'NOT_FOUND');
      }

      await prisma.candidate.delete({ where: { id: existing.id } });
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  }
);

export default router;
