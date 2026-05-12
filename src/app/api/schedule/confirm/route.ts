import { and, eq, sql } from 'drizzle-orm'
import { db, schema } from '@/db'
import { fail, ok } from '@/lib/api'
import { getCurrentTeamId, getRequestUser, isAdminRole } from '@/lib/request'

async function getAdminTeamContext() {
  const requestUser = getRequestUser()

  if (!requestUser) {
    return { error: fail('未登录', 401, 'UNAUTHENTICATED') }
  }

  if (!isAdminRole(requestUser.role)) {
    return { error: fail('权限不足', 403, 'FORBIDDEN') }
  }

  const teamId = await getCurrentTeamId(requestUser.id)

  if (!teamId) {
    return { error: fail('未找到当前团队', 400, 'TEAM_NOT_FOUND') }
  }

  return { requestUser, teamId }
}

export async function PUT(request: Request) {
  const context = await getAdminTeamContext()

  if ('error' in context) {
    return context.error
  }

  const body = await request.json().catch(() => null)
  const scheduleId = Number(body?.scheduleId)

  if (!scheduleId) {
    return fail('请提供有效的 scheduleId', 422, 'INVALID_INPUT')
  }

  const [schedule] = await db
    .select({
      id: schema.schedules.id,
      status: schema.schedules.status,
      templateId: schema.schedules.templateId,
      weekYear: schema.schedules.weekYear,
      teamId: schema.scheduleTemplates.teamId,
    })
    .from(schema.schedules)
    .innerJoin(schema.scheduleTemplates, eq(schema.schedules.templateId, schema.scheduleTemplates.id))
    .where(and(eq(schema.schedules.id, scheduleId), eq(schema.scheduleTemplates.teamId, context.teamId)))
    .limit(1)

  if (!schedule) {
    return fail('排班不存在', 404, 'SCHEDULE_NOT_FOUND')
  }

  if (schedule.status === 'confirmed') {
    return ok({ confirmed: true, alreadyConfirmed: true })
  }

  const slots = await db
    .select({ userId: schema.scheduleSlots.userId })
    .from(schema.scheduleSlots)
    .where(eq(schema.scheduleSlots.scheduleId, scheduleId))
  const counts = new Map<number, number>()

  for (const slot of slots) {
    if (slot.userId) {
      counts.set(slot.userId, (counts.get(slot.userId) ?? 0) + 1)
    }
  }

  await db
    .update(schema.schedules)
    .set({ status: 'confirmed', confirmedAt: new Date().toISOString() })
    .where(eq(schema.schedules.id, scheduleId))

  for (const [userId, count] of Array.from(counts.entries())) {
    const [existing] = await db
      .select({ id: schema.dutyStats.id })
      .from(schema.dutyStats)
      .where(and(eq(schema.dutyStats.userId, userId), eq(schema.dutyStats.teamId, context.teamId)))
      .limit(1)

    if (existing) {
      await db
        .update(schema.dutyStats)
        .set({ totalCount: sql`${schema.dutyStats.totalCount} + ${count}`, lastUpdated: new Date().toISOString() })
        .where(eq(schema.dutyStats.id, existing.id))
    } else {
      await db.insert(schema.dutyStats).values({
        userId,
        teamId: context.teamId,
        totalCount: count,
        lastUpdated: new Date().toISOString(),
      })
    }
  }

  return ok({ confirmed: true, updatedMembers: counts.size })
}
