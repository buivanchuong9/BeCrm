import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../core/database/prisma.service';

@Injectable()
export class NotificationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Creates every input as one atomic batch (all-or-nothing) — verbatim
   * atomicity semantics of the pre-extraction operations.service.ts
   * runAutomation(), which wrapped its notification.create() calls in a
   * single $transaction, separate from (and not atomic with) whatever the
   * caller does afterward. */
  createMany(inputs: Prisma.NotificationCreateInput[]) {
    if (inputs.length === 0) return Promise.resolve([]);
    return this.prisma.$transaction(
      inputs.map((input) => this.prisma.notification.create({ data: input })),
    );
  }

  /** `recipients` is one user id, a set of user ids, or undefined for everyone. */
  findMany(recipients: string | string[] | undefined) {
    const where: Prisma.NotificationWhereInput =
      recipients === undefined
        ? {}
        : { recipientId: Array.isArray(recipients) ? { in: recipients } : recipients };
    return this.prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' } });
  }

  async findUserIdsInOrganizations(organizationIds: string[]): Promise<string[]> {
    const rows = await this.prisma.userMembership.findMany({
      where: { organizationId: { in: organizationIds }, status: 'active' },
      select: { userId: true },
      distinct: ['userId'],
    });
    return rows.map((row) => row.userId);
  }

  countUnread(recipientId: string) {
    return this.prisma.notification.count({ where: { recipientId, read: false } });
  }

  findById(id: string) {
    return this.prisma.notification.findUnique({ where: { id } });
  }

  markRead(id: string) {
    return this.prisma.notification.update({ where: { id }, data: { read: true } });
  }

  markRetry(id: string) {
    return this.prisma.notification.update({
      where: { id },
      data: { status: 'queued', failureReason: null, retryCount: { increment: 1 } },
    });
  }
}
