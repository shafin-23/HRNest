import { Prisma } from '@prisma/client';
import { Request } from 'express';
import { prisma } from './prisma';

interface AuditInput {
  companyId: string;
  userId?: string;
  action: string;
  entity: string;
  entityId?: string;
  details?: Prisma.InputJsonValue;
  req?: Request;
}

export async function createAuditLog(input: AuditInput): Promise<void> {
  try {
    const ipAddress =
      input.req?.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
      input.req?.socket.remoteAddress ||
      undefined;

    await prisma.auditLog.create({
      data: {
        companyId: input.companyId,
        userId: input.userId,
        action: input.action,
        entity: input.entity,
        entityId: input.entityId,
        details: input.details,
        ipAddress,
      },
    });
  } catch (err) {
    console.error('Failed to write audit log:', err);
  }
}
