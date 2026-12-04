import { Injectable } from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { ConflictAppError, ForbiddenAppError, NotFoundAppError } from '../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { asDate } from './visit-flow';
import { CreateRoomRequest, CreateShiftRequest, UpdateRoomRequest } from './visits.dto';

const MANAGERS: UserRole[] = ['medical_administrator', 'super_administrator'];

@Injectable()
export class ClinicRoomsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Null means every clinic. */
  private scope(principal: AuthenticatedPrincipal, roles?: UserRole[]): string[] | null {
    const held = principal.memberships.filter(
      (m) => m.role !== 'patient' && (!roles || roles.includes(m.role)),
    );
    if (!held.length) {
      throw new ForbiddenAppError(
        'AUTH_FORBIDDEN',
        'Chỉ quản trị y tế hoặc quản trị cấp cao được quản lý phòng và ca trực.',
      );
    }
    return held.some((m) => m.role === 'super_administrator')
      ? null
      : held.map((m) => m.organizationId);
  }

  private where(clinics: string[] | null) {
    return clinics ? { organizationId: { in: clinics } } : {};
  }

  private present(room: { id: string; clinicLocationId: string; name: string; active: boolean }) {
    const { id, clinicLocationId, name, active } = room;
    return { id, clinicLocationId, name, active };
  }

  async rooms(principal: AuthenticatedPrincipal) {
    const rows = await this.prisma.clinicRoom.findMany({
      where: this.where(this.scope(principal)),
      orderBy: { name: 'asc' },
    });
    return { data: rows.map((row) => this.present(row)) };
  }

  async createRoom(principal: AuthenticatedPrincipal, dto: CreateRoomRequest) {
    const clinics = this.scope(principal, MANAGERS);
    const location = await this.prisma.clinicLocation.findFirst({
      where: { id: dto.clinicLocationId, ...this.where(clinics) },
    });
    if (!location)
      throw new NotFoundAppError('Không tìm thấy cơ sở khám.', 'CLINIC_LOCATION_NOT_FOUND');
    const room = await this.unique('Cơ sở này đã có phòng cùng tên.', () =>
      this.prisma.clinicRoom.create({
        data: {
          organizationId: location.organizationId,
          clinicLocationId: location.id,
          name: dto.name.trim(),
        },
      }),
    );
    return { data: this.present(room) };
  }

  private async room(principal: AuthenticatedPrincipal, id: string) {
    const room = await this.prisma.clinicRoom.findFirst({
      where: { id, ...this.where(this.scope(principal, MANAGERS)) },
    });
    if (!room) throw new NotFoundAppError('Không tìm thấy phòng.');
    return room;
  }

  async updateRoom(principal: AuthenticatedPrincipal, id: string, dto: UpdateRoomRequest) {
    await this.room(principal, id);
    const room = await this.unique('Cơ sở này đã có phòng cùng tên.', () =>
      this.prisma.clinicRoom.update({
        where: { id },
        data: { name: dto.name?.trim(), active: dto.active },
      }),
    );
    return { data: this.present(room) };
  }

  private async presentShifts(
    rows: Array<{ id: string; roomId: string; practitionerId: string; date: Date; shift: string }>,
  ) {
    const users = await this.prisma.user.findMany({
      where: { id: { in: rows.map((r) => r.practitionerId) } },
      select: { id: true, displayName: true },
    });
    return rows.map((r) => ({
      id: r.id,
      roomId: r.roomId,
      practitionerId: r.practitionerId,
      practitionerName: users.find((u) => u.id === r.practitionerId)?.displayName ?? '',
      date: r.date.toISOString().slice(0, 10),
      shift: r.shift,
    }));
  }

  async shifts(principal: AuthenticatedPrincipal, date: string) {
    const rows = await this.prisma.roomShift.findMany({
      where: { date: asDate(date), room: this.where(this.scope(principal)) },
      orderBy: [{ shift: 'asc' }, { roomId: 'asc' }],
    });
    return { data: await this.presentShifts(rows) };
  }

  async createShift(principal: AuthenticatedPrincipal, dto: CreateShiftRequest) {
    const room = await this.room(principal, dto.roomId);
    if (!room.active) throw new ConflictAppError('CONFLICT', 'Phòng này đang ngừng sử dụng.');
    const doctor = await this.prisma.practitionerClinicAssignment.findFirst({
      where: {
        practitionerUserId: dto.practitionerId,
        clinicLocationId: room.clinicLocationId,
        active: true,
      },
    });
    if (!doctor) throw new NotFoundAppError('Bác sĩ này không làm việc tại cơ sở của phòng.');
    const shift = await this.unique(
      'Phòng đã có bác sĩ trong ca này, hoặc bác sĩ đã trực phòng khác cùng ca.',
      () =>
        this.prisma.roomShift.create({
          data: {
            roomId: room.id,
            practitionerId: dto.practitionerId,
            date: asDate(dto.date),
            shift: dto.shift,
          },
        }),
    );
    const [data] = await this.presentShifts([shift]);
    return { data };
  }

  async deleteShift(principal: AuthenticatedPrincipal, id: string): Promise<void> {
    const { count } = await this.prisma.roomShift.deleteMany({
      where: { id, room: this.where(this.scope(principal, MANAGERS)) },
    });
    if (!count) throw new NotFoundAppError('Không tìm thấy ca trực.');
  }

  private async unique<T>(message: string, work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictAppError('CONFLICT', message);
      }
      throw error;
    }
  }
}
