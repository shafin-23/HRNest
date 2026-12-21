import { DocumentCategory } from '@prisma/client';
import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { createAuditLog } from '../lib/audit';
import { createNotifications } from '../lib/notify';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { AppError } from '../utils/errors';

const router = Router();
router.use(authenticate);

const uploadDocumentSchema = z.object({
  employeeId: z.string().optional(),
  title: z.string().trim().min(2, 'Document title is required'),
  category: z.nativeEnum(DocumentCategory).default('OTHER'),
  fileName: z.string().trim().min(1),
  mimeType: z.string().trim().default('application/octet-stream'),
  fileSize: z.coerce.number().int().min(1).max(8 * 1024 * 1024, 'Max file size is 8 MB'),
  fileData: z.string().min(10, 'File payload is required'),
  expiresAt: z.string().optional().nullable(),
  hrOnly: z.boolean().default(true),
  notes: z.string().trim().optional().nullable(),
});

const updateDocumentSchema = z.object({
  title: z.string().trim().min(2).optional(),
  category: z.nativeEnum(DocumentCategory).optional(),
  expiresAt: z.string().optional().nullable(),
  hrOnly: z.boolean().optional(),
  notes: z.string().trim().optional().nullable(),
});

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;
    const isAdminOrHR = req.user!.role === 'ADMIN' || req.user!.role === 'HR_MANAGER';
    const categoryParam = typeof req.query.category === 'string' ? req.query.category.toUpperCase() : '';
    const employeeIdParam = typeof req.query.employeeId === 'string' ? req.query.employeeId.trim() : '';

    const documents = await prisma.employeeDocument.findMany({
      where: {
        companyId,
        ...(categoryParam && Object.values(DocumentCategory).includes(categoryParam as DocumentCategory)
          ? { category: categoryParam as DocumentCategory }
          : {}),
        ...(isAdminOrHR
          ? employeeIdParam && employeeIdParam !== 'all'
            ? { employeeId: employeeIdParam }
            : {}
          : {
              employeeId: req.user!.employeeId || '__none__',
              hrOnly: false,
            }),
      },
      select: {
        id: true,
        employeeId: true,
        title: true,
        category: true,
        fileName: true,
        mimeType: true,
        fileSize: true,
        expiresAt: true,
        hrOnly: true,
        notes: true,
        createdAt: true,
        employee: {
          select: {
            id: true,
            fullName: true,
            employeeCode: true,
            department: { select: { name: true } },
          },
        },
        uploadedBy: { select: { fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const now = new Date();
    const todayStart = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    const in30Days = new Date(todayStart.getTime() + 30 * 86400000);

    const enriched = documents.map((doc) => {
      let expiryState: 'NONE' | 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' = 'NONE';
      let daysUntilExpiry: number | null = null;
      if (doc.expiresAt) {
        daysUntilExpiry = Math.ceil((doc.expiresAt.getTime() - todayStart.getTime()) / 86400000);
        if (doc.expiresAt < todayStart) expiryState = 'EXPIRED';
        else if (doc.expiresAt <= in30Days) expiryState = 'EXPIRING_SOON';
        else expiryState = 'VALID';
      }
      return { ...doc, expiryState, daysUntilExpiry };
    });

    res.json({
      summary: {
        total: enriched.length,
        hrOnlyCount: enriched.filter((d) => d.hrOnly).length,
        expiringSoonCount: enriched.filter((d) => d.expiryState === 'EXPIRING_SOON').length,
        expiredCount: enriched.filter((d) => d.expiryState === 'EXPIRED').length,
      },
      documents: enriched,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/download', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;
    const id = String(req.params.id);
    const isAdminOrHR = req.user!.role === 'ADMIN' || req.user!.role === 'HR_MANAGER';

    const doc = await prisma.employeeDocument.findFirst({ where: { id, companyId } });
    if (!doc) throw new AppError('Document not found', 404, 'NOT_FOUND');

    if (!isAdminOrHR && (doc.hrOnly || doc.employeeId !== req.user!.employeeId)) {
      throw new AppError('This document is restricted to Admin / HR personnel', 403, 'FORBIDDEN');
    }

    res.json({
      id: doc.id,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      fileData: doc.fileData,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.user!.companyId;
    const isAdminOrHR = req.user!.role === 'ADMIN' || req.user!.role === 'HR_MANAGER';
    const data = uploadDocumentSchema.parse(req.body);

    const targetEmployeeId = isAdminOrHR
      ? data.employeeId || req.user!.employeeId
      : req.user!.employeeId;

    if (!targetEmployeeId) {
      throw new AppError('Employee profile is required to upload documents', 400, 'EMPLOYEE_REQUIRED');
    }

    const emp = await prisma.employee.findFirst({ where: { id: targetEmployeeId, companyId } });
    if (!emp) throw new AppError('Employee not found', 404, 'NOT_FOUND');

    const effectiveHrOnly = isAdminOrHR ? data.hrOnly : false;

    const doc = await prisma.employeeDocument.create({
      data: {
        companyId,
        employeeId: emp.id,
        uploadedById: req.user!.id,
        title: data.title,
        category: data.category,
        fileName: data.fileName,
        mimeType: data.mimeType,
        fileSize: data.fileSize,
        fileData: data.fileData,
        expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
        hrOnly: effectiveHrOnly,
        notes: data.notes || null,
      },
      select: {
        id: true,
        title: true,
        category: true,
        fileName: true,
        fileSize: true,
        expiresAt: true,
        hrOnly: true,
        createdAt: true,
      },
    });

    await createAuditLog({
      companyId,
      userId: req.user!.id,
      action: 'DOCUMENT_UPLOADED',
      entity: 'employee_document',
      entityId: doc.id,
      details: { employeeName: emp.fullName, title: doc.title, category: doc.category, hrOnly: doc.hrOnly },
      req,
    });

    if (!isAdminOrHR) {
      await createNotifications({
        companyId,
        roles: ['ADMIN', 'HR_MANAGER'],
        type: 'DOCUMENT',
        title: 'Employee Uploaded Document',
        message: `${emp.fullName} uploaded "${doc.title}" (${doc.category.replace('_', ' ')}).`,
        link: '/documents',
      });
    }

    res.status(201).json(doc);
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/:id',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const id = String(req.params.id);
      const data = updateDocumentSchema.parse(req.body);

      const existing = await prisma.employeeDocument.findFirst({ where: { id, companyId } });
      if (!existing) throw new AppError('Document not found', 404, 'NOT_FOUND');

      const updated = await prisma.employeeDocument.update({
        where: { id: existing.id },
        data: {
          ...(data.title !== undefined && { title: data.title }),
          ...(data.category !== undefined && { category: data.category }),
          ...(data.expiresAt !== undefined && {
            expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
          }),
          ...(data.hrOnly !== undefined && { hrOnly: data.hrOnly }),
          ...(data.notes !== undefined && { notes: data.notes }),
        },
        select: { id: true, title: true, hrOnly: true, expiresAt: true, category: true },
      });

      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/:id',
  requireRole('ADMIN', 'HR_MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;
      const id = String(req.params.id);

      const existing = await prisma.employeeDocument.findFirst({ where: { id, companyId } });
      if (!existing) throw new AppError('Document not found', 404, 'NOT_FOUND');

      await prisma.employeeDocument.delete({ where: { id: existing.id } });

      await createAuditLog({
        companyId,
        userId: req.user!.id,
        action: 'DOCUMENT_DELETED',
        entity: 'employee_document',
        entityId: existing.id,
        details: { title: existing.title },
        req,
      });

      res.status(204).send();
    } catch (err) {
      next(err);
    }
  }
);

export default router;
