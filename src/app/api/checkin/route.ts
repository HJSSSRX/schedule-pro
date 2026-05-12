import { and, asc, eq } from 'drizzle-orm'
import { db, schema } from '@/db'
import { fail, ok } from '@/lib/api'
import { getCurrentTeamId, getRequestUser } from '@/lib/request'

async function getTeamContext() {
  const requestUser = getRequestUser()

  if (!requestUser) {
    return { error: fail('未登录', 401, 'UNAUTHENTICATED') }
  }

  const teamId = await getCurrentTeamId(requestUser.id)

  if (!teamId) {
    return { error: fail('未找到当前团队', 400, 'TEAM_NOT_FOUND') }
  }

  return { requestUser, teamId }
}

async function getScheduleInTeam(scheduleId: number, teamId: number) {
  const [schedule] = await db
    .select({
      id: schema.schedules.id,
      status: schema.schedules.status,
      weekYear: schema.schedules.weekYear,
      templateId: schema.schedules.templateId,
    })
    .from(schema.schedules)
    .innerJoin(schema.scheduleTemplates, eq(schema.schedules.templateId, schema.scheduleTemplates.id))
    .where(and(eq(schema.schedules.id, scheduleId), eq(schema.scheduleTemplates.teamId, teamId)))
    .limit(1)

  return schedule ?? null
}

export async function GET(request: Request) {
  const context = await getTeamContext()

  if ('error' in context) {
    return context.error
  }

  const { searchParams } = new URL(request.url)
  const scheduleId = Number(searchParams.get('scheduleId'))

  if (!scheduleId) {
    return fail('请提供有效的 scheduleId', 422, 'INVALID_QUERY')
  }

  const schedule = await getScheduleInTeam(scheduleId, context.teamId)

  if (!schedule) {
    return fail('排班不存在', 404, 'SCHEDULE_NOT_FOUND')
  }

  const slots = await db
    .select({
      id: schema.scheduleSlots.id,
      dayIndex: schema.scheduleSlots.dayIndex,
      periodIndex: schema.scheduleSlots.periodIndex,
      userId: schema.scheduleSlots.userId,
      displayName: schema.users.displayName,
      checkedAt: schema.checkins.checkedAt,
    })
    .from(schema.scheduleSlots)
    .leftJoin(schema.users, eq(schema.scheduleSlots.userId, schema.users.id))
    .leftJoin(schema.checkins, eq(schema.checkins.slotId, schema.scheduleSlots.id))
    .where(eq(schema.scheduleSlots.scheduleId, scheduleId))
    .orderBy(asc(schema.scheduleSlots.dayIndex), asc(schema.scheduleSlots.periodIndex))

  return ok({ schedule, slots })
}

export async function POST(request: Request) {
  const context = await getTeamContext()

  if ('error' in context) {
    return context.error
  }

  const body = await request.json().catch(() => null)
  const slotId = Number(body?.slotId)

  if (!slotId) {
    return fail('请提供有效的 slotId', 422, 'INVALID_INPUT')
  }

  const [slot] = await db
    .select({
      id: schema.scheduleSlots.id,
      userId: schema.scheduleSlots.userId,
      scheduleId: schema.scheduleSlots.scheduleId,
      status: schema.schedules.status,
      teamId: schema.scheduleTemplates.teamId,
    })
    .from(schema.scheduleSlots)
    .innerJoin(schema.schedules, eq(schema.scheduleSlots.scheduleId, schema.schedules.id))
    .innerJoin(schema.scheduleTemplates, eq(schema.schedules.templateId, schema.scheduleTemplates.id))
    .where(and(eq(schema.scheduleSlots.id, slotId), eq(schema.scheduleTemplates.teamId, context.teamId)))
    .limit(1)

  if (!slot) {
    return fail('排班时段不存在', 404, 'SLOT_NOT_FOUND')
  }

  if (slot.status !== 'confirmed') {
    return fail('排班未确认，暂不能打卡', 400, 'SCHEDULE_NOT_CONFIRMED')
  }

  if (!slot.userId || slot.userId !== context.requestUser.id) {
    return fail('只能为自己被安排的时段打卡', 403, 'FORBIDDEN')
  }

  const [existing] = await db
    .select({ id: schema.checkins.id, checkedAt: schema.checkins.checkedAt })
    .from(schema.checkins)
    .where(and(eq(schema.checkins.slotId, slotId), eq(schema.checkins.userId, context.requestUser.id)))
    .limit(1)

  if (existing) {
    return ok({ checkin: existing, alreadyChecked: true })
  }

  const [checkin] = await db
    .insert(schema.checkins)
    .values({ slotId, userId: context.requestUser.id })
    .returning({ id: schema.checkins.id, checkedAt: schema.checkins.checkedAt })

  return ok({ checkin, alreadyChecked: false }, 201)
}
