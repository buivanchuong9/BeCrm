// Gộp cơ sở "dermahealth" vào "DERMAHEALTH": chuyển bệnh nhân, hồ sơ, lịch hẹn và nhân sự,
// rồi đóng cơ sở nguồn để không còn dữ liệu mới rơi sang đó. Không xóa dòng nào.
// Mặc định chạy thử (hoàn tác toàn bộ); thêm --apply để ghi. SAO LƯU DATABASE TRƯỚC KHI GHI.
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const SOURCE = 'dermahealth';
const TARGET = 'DERMAHEALTH';
const APPLY = process.argv.includes('--apply');
const DRY_RUN = new Error('dry-run');

// Dữ liệu đi theo cơ sở. audit_events giữ nguyên vì là nhật ký, không được sửa.
const DATA_TABLES = [
  'patients',
  'appointments',
  'medical_encounters',
  'lesions',
  'lab_orders',
  'lab_tests',
  'lab_rejections',
  'conversations',
  'queue_tickets',
  'ai_skin_analysis_cases',
  'allergy_intolerances',
  'allergy_knowledge_assessments',
  'vital_observations',
  'patient_profile_narratives',
  'patient_problem_list_entries',
  'patient_current_medications',
  'dermatology_adverse_events',
  'staff_groups',
  'staff_invitations',
  'workflow_templates',
  'kiosk_devices',
];
// Những bảng có cột trỏ tới địa điểm khám.
const LOCATED_TABLES = [
  'appointments',
  'medical_encounters',
  'conversations',
  'allergy_intolerances',
  'allergy_knowledge_assessments',
  'vital_observations',
  'kiosk_devices',
];

async function main(tx) {
  const source = await tx.organization.findUniqueOrThrow({ where: { code: SOURCE } });
  const target = await tx.organization.findUniqueOrThrow({ where: { code: TARGET } });
  const run = (sql, ...values) => tx.$executeRawUnsafe(sql, ...values);
  const report = (label, count) => count && console.log(`  ${label}: ${count}`);

  // Địa điểm và khoa cùng mã thì dùng bản của đích, chưa có thì chuyển sang.
  const clinics = new Map();
  for (const clinic of await tx.clinicLocation.findMany({ where: { organizationId: source.id } })) {
    const twin = await tx.clinicLocation.findFirst({
      where: { organizationId: target.id, code: clinic.code },
    });
    if (twin) clinics.set(clinic.id, twin.id);
    else {
      await tx.clinicLocation.update({ where: { id: clinic.id }, data: { organizationId: target.id } });
      report(`chuyen dia diem ${clinic.code}`, 1);
    }
  }
  const clinicOf = (id) => clinics.get(id) ?? id;

  const departments = new Map();
  for (const department of await tx.department.findMany({ where: { organizationId: source.id } })) {
    const twin = await tx.department.findFirst({
      where: { organizationId: target.id, code: department.code },
    });
    if (twin) departments.set(department.id, twin.id);
    else {
      await tx.department.update({
        where: { id: department.id },
        data: {
          organizationId: target.id,
          clinicLocationId: department.clinicLocationId && clinicOf(department.clinicLocationId),
        },
      });
    }
  }
  const departmentOf = (id) => id && (departments.get(id) ?? id);

  // Mã bệnh nhân trùng nhau giữa hai bên thì cấp mã mới cho bên nguồn.
  const renamed = await run(
    `WITH top AS (
       SELECT COALESCE(MAX((regexp_match(code, '^PT-(\\d+)$'))[1]::int), 1000) AS n
       FROM patients WHERE organization_id IN ($1::uuid, $2::uuid)
     ), clash AS (
       SELECT s.id, ROW_NUMBER() OVER (ORDER BY s.code) AS i
       FROM patients s JOIN patients t ON t.code = s.code AND t.organization_id = $2::uuid
       WHERE s.organization_id = $1::uuid
     )
     UPDATE patients p SET code = 'PT-' || (top.n + clash.i)
     FROM top, clash WHERE p.id = clash.id`,
    source.id,
    target.id,
  );
  report('doi ma benh nhan bi trung', renamed);

  for (const table of DATA_TABLES) {
    report(
      table,
      await run(
        `UPDATE ${table} SET organization_id = $2::uuid WHERE organization_id = $1::uuid`,
        source.id,
        target.id,
      ),
    );
  }
  for (const [from, to] of clinics) {
    for (const table of LOCATED_TABLES) {
      await run(
        `UPDATE ${table} SET clinic_location_id = $2::uuid WHERE clinic_location_id = $1::uuid`,
        from,
        to,
      );
    }
    // Số thứ tự đã cấp trùng nhau thì để nguyên địa điểm cũ.
    await run(
      `UPDATE queue_tickets q SET clinic_location_id = $2::uuid
       WHERE q.clinic_location_id = $1::uuid AND NOT EXISTS (
         SELECT 1 FROM queue_tickets t WHERE t.clinic_location_id = $2::uuid
           AND t.clinic_date = q.clinic_date AND t.department = q.department
           AND t.seq_number = q.seq_number)`,
      from,
      to,
    );
    report(
      'phong kham',
      await run(
        `UPDATE clinic_rooms r SET organization_id = $3::uuid, clinic_location_id = $2::uuid
         WHERE r.clinic_location_id = $1::uuid AND NOT EXISTS (
           SELECT 1 FROM clinic_rooms t WHERE t.clinic_location_id = $2::uuid AND t.name = r.name)`,
        from,
        to,
        target.id,
      ),
    );
  }
  await run(
    `UPDATE clinic_rooms SET organization_id = $2::uuid
     WHERE organization_id = $1::uuid AND clinic_location_id NOT IN
       (SELECT id FROM clinic_locations WHERE organization_id = $1::uuid)`,
    source.id,
    target.id,
  );
  report(
    'cau hinh tinh nang',
    await run(
      `UPDATE feature_flag_overrides f SET organization_id = $2::uuid
       WHERE f.organization_id = $1::uuid AND NOT EXISTS (
         SELECT 1 FROM feature_flag_overrides t
         WHERE t.organization_id = $2::uuid AND t.feature_key = f.feature_key)`,
      source.id,
      target.id,
    ),
  );

  // Lịch làm việc của bác sĩ: bên đích đã có thì tắt bản nguồn, chưa có thì chuyển.
  for (const item of await tx.practitionerClinicAssignment.findMany({
    where: { organizationId: source.id },
  })) {
    const key = {
      practitionerUserId: item.practitionerUserId,
      clinicLocationId: clinicOf(item.clinicLocationId),
      departmentId: departmentOf(item.departmentId),
    };
    const twin = await tx.practitionerClinicAssignment.findFirst({
      where: { ...key, organizationId: target.id },
    });
    await tx.practitionerClinicAssignment.update({
      where: { id: item.id },
      data: twin ? { active: false } : { ...key, organizationId: target.id },
    });
  }

  // Nhân sự: cấp vai trò tương ứng ở đích rồi thu hồi vai trò ở nguồn.
  const memberships = await tx.userMembership.findMany({
    where: { organizationId: source.id, status: 'active' },
  });
  for (const item of memberships) {
    const where = { userId: item.userId, organizationId: target.id, role: item.role };
    const twin = await tx.userMembership.findFirst({ where, orderBy: { status: 'asc' } });
    if (!twin) {
      await tx.userMembership.create({
        data: {
          ...where,
          clinicLocationId: item.clinicLocationId && clinicOf(item.clinicLocationId),
          departmentId: departmentOf(item.departmentId),
        },
      });
    } else if (twin.status !== 'active') {
      console.log(`  CANH BAO: vai tro ${item.role} cua user ${item.userId} o ${TARGET} dang bi thu hoi.`);
    }
    await tx.userMembership.update({ where: { id: item.id }, data: { status: 'revoked' } });
  }
  report('chuyen vai tro nhan su', memberships.length);

  await tx.clinicLocation.updateMany({
    where: { organizationId: source.id },
    data: { status: 'inactive' },
  });
  await tx.organization.update({ where: { id: source.id }, data: { status: 'inactive' } });
  await tx.auditEvent.create({
    data: {
      action: 'admin.organizations_merged',
      resourceType: 'organization',
      resourceId: source.id,
      organizationId: target.id,
      result: 'success',
      reason: `Gop ${SOURCE} vao ${TARGET}`,
      sourceModule: 'merge-organizations',
    },
  });
  console.log(`  dong co so ${SOURCE}`);
}

prisma
  .$transaction(
    async (tx) => {
      await main(tx);
      if (!APPLY) throw DRY_RUN;
    },
    { timeout: 120_000 },
  )
  .then(() => console.log('DA GHI vao database.'))
  .catch((error) => {
    if (error === DRY_RUN) return console.log('CHAY THU: chua ghi gi. Them --apply de ghi.');
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
