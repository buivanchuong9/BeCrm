// Gắn THÊM các bác sĩ của phòng khám nguồn vào phòng khám đích. Chỉ tạo dòng mới,
// không sửa, không xóa. Mặc định chạy thử (hoàn tác toàn bộ); thêm --apply để ghi.
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const SOURCE = 'dermahealth';
const TARGET = 'DERMAHEALTH';
const APPLY = process.argv.includes('--apply');
const DRY_RUN = new Error('dry-run');

// Chỉ dùng cho bác sĩ chưa có ca nào: Thứ 2 - Thứ 6, 08:00-11:30 và 13:30-17:00.
const DEFAULT_HOURS = [1, 2, 3, 4, 5].flatMap((dayOfWeek) => [
  { dayOfWeek, startMinute: 480, endMinute: 690 },
  { dayOfWeek, startMinute: 810, endMinute: 1020 },
]);

async function main(tx) {
  const source = await tx.organization.findUniqueOrThrow({ where: { code: SOURCE } });
  const target = await tx.organization.findUniqueOrThrow({ where: { code: TARGET } });
  const today = new Date(new Date().toISOString().slice(0, 10));
  const assignments = await tx.practitionerClinicAssignment.findMany({
    where: { organizationId: source.id, active: true },
    include: {
      clinicLocation: true,
      department: true,
      schedules: { where: { active: true, OR: [{ effectiveTo: null }, { effectiveTo: { gte: today } }] } },
      practitioner: { include: { user: { select: { displayName: true } } } },
    },
  });
  console.log(`Nguon ${SOURCE}: ${assignments.length} phan cong. Dich: ${TARGET}.`);

  for (const item of assignments) {
    const name = item.practitioner.user.displayName;
    const location =
      (await tx.clinicLocation.findFirst({
        where: { organizationId: target.id, code: item.clinicLocation.code },
      })) ??
      (await tx.clinicLocation.create({
        data: {
          organizationId: target.id,
          code: item.clinicLocation.code,
          name: item.clinicLocation.name,
          timezone: item.clinicLocation.timezone,
        },
      }));
    const department =
      (await tx.department.findFirst({
        where: { organizationId: target.id, code: item.department.code },
      })) ??
      (await tx.department.create({
        data: {
          organizationId: target.id,
          clinicLocationId: location.id,
          code: item.department.code,
          name: item.department.name,
        },
      }));
    const where = { userId: item.practitionerUserId, organizationId: target.id, role: 'doctor' };
    if (!(await tx.userMembership.findFirst({ where }))) {
      await tx.userMembership.create({
        data: { ...where, clinicLocationId: location.id, departmentId: department.id },
      });
    }
    const key = {
      practitionerUserId: item.practitionerUserId,
      clinicLocationId: location.id,
      departmentId: department.id,
    };
    if (await tx.practitionerClinicAssignment.findFirst({ where: key })) {
      console.log(`  BO QUA (da co): ${name}`);
      continue;
    }
    const created = await tx.practitionerClinicAssignment.create({
      data: {
        ...key,
        organizationId: target.id,
        slotDurationMinutes: item.slotDurationMinutes,
        capacity: item.capacity,
      },
    });
    const hours = item.schedules.length
      ? item.schedules.map((s) => ({
          dayOfWeek: s.dayOfWeek,
          startMinute: s.startMinute,
          endMinute: s.endMinute,
          effectiveFrom: s.effectiveFrom,
          effectiveTo: s.effectiveTo,
        }))
      : DEFAULT_HOURS.map((h) => ({ ...h, effectiveFrom: today }));
    await tx.practitionerSchedule.createMany({
      data: hours.map((h) => ({ ...h, assignmentId: created.id })),
    });
    await tx.auditEvent.create({
      data: {
        action: 'admin.practitioner_linked',
        resourceType: 'user',
        resourceId: item.practitionerUserId,
        organizationId: target.id,
        clinicLocationId: location.id,
        result: 'success',
        reason: `Gan bac si tu ${SOURCE} sang ${TARGET}`,
        sourceModule: 'link-doctors',
      },
    });
    const kind = item.schedules.length ? 'sao chep lich cu' : 'LICH MAC DINH T2-T6';
    console.log(`  THEM: ${name} | ${hours.length} ca (${kind})`);
  }
}

prisma
  .$transaction(
    async (tx) => {
      await main(tx);
      if (!APPLY) throw DRY_RUN;
    },
    { timeout: 60_000 },
  )
  .then(() => console.log('DA GHI vao database.'))
  .catch((error) => {
    if (error === DRY_RUN) return console.log('CHAY THU: chua ghi gi. Them --apply de ghi.');
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
