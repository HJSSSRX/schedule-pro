import { and, asc, eq } from 'drizzle-orm'
import { db, schema } from '@/db'
import { fail, ok } from '@/lib/api'
import { getCurrentTeamId, getRequestUser, isAdminRole } from '@/lib/request'
import {
  generateBalancedSchedule,
  type ScheduleConstraints,
  type ScheduleDay,
  type SchedulePeriod,
} from '@/lib/schedule-algorithm'

async function getTeamContext(requireAdmin = false) {
  const requestUser = getRequestUser()

  if (!requestUser) {
    return { error: fail('未登录', 401, 'UNAUTHENTICATED') }
  }

  if (requireAdmin && !isAdminRole(requestUser.role)) {
    return { error: fail('权限不足', 403, 'FORBIDDEN') }
  }

  const teamId = await getCurrentTeamId(requestUser.id)

  if (!teamId) {
    return { error: fail('未找到当前团队', 400, 'TEAM_NOT_FOUND') }
  }

  return { requestUser, teamId }
}

function parseJsonField(value: string, fallback: unknown) {
  try {
    return JSON.parse(value)
  } catch {
    return fallback
  }
}

async function getTemplate(templateId: number, teamId: number) {
  const [template] = await db
    .select()
    .from(schema.scheduleTemplates)
    .where(and(eq(schema.scheduleTemplates.id, templateId), eq(schema.scheduleTemplates.teamId, teamId)))
    .limit(1)

  return template ?? null
}

async function getSchedule(templateId: number, weekYear: string) {
  const [schedule] = await db
    .select()
    .from(schema.schedules)
    .where(and(eq(schema.schedules.templateId, templateId), eq(schema.schedules.weekYear, weekYear)))
    .limit(1)

  return schedule ?? null
}

async function getScheduleSlots(scheduleId: number) {
  return db
    .select({
      id: schema.scheduleSlots.id,
      dayIndex: schema.scheduleSlots.dayIndex,
      periodIndex: schema.scheduleSlots.periodIndex,
      userId: schema.scheduleSlots.userId,
      displayName: schema.users.displayName,
      username: schema.users.username,
    })
    .from(schema.scheduleSlots)
    .leftJoin(schema.users, eq(schema.scheduleSlots.userId, schema.users.id))
    .where(eq(schema.scheduleSlots.scheduleId, scheduleId))
    .orderBy(asc(schema.scheduleSlots.dayIndex), asc(schema.scheduleSlots.periodIndex))
}

export async function GET(request: Request) {
  const context = await getTeamContext()

  if ('error' in context) {
    return context.error
  }

  const { searchParams } = new URL(request.url)
  const templateId = Number(searchParams.get('templateId'))
  const weekYear = searchParams.get('weekYear') ?? ''

  if (!templateId || !/^\d{4}-W\d{2}$/.test(weekYear)) {
    return fail('请提供有效的 templateId 和 weekYear', 422, 'INVALID_QUERY')
  }

  const template = await getTemplate(templateId, context.teamId)

  if (!template) {
    return fail('模板不存在', 404, 'TEMPLATE_NOT_FOUND')
  }

  const schedule = await getSchedule(templateId, weekYear)

  if (!schedule) {
    return ok({
      schedule: null,
      template: {
        ...template,
        daysConfig: parseJsonField(template.daysConfig, []),
        periodsConfig: parseJsonField(template.periodsConfig, []),
        constraints: parseJsonField(template.constraints, {}),
      },
      slots: [],
    })
  }

  const slots = await getScheduleSlots(schedule.id)

  return ok({
    schedule,
    template: {
      ...template,
      daysConfig: parseJsonField(template.daysConfig, []),
      periodsConfig: parseJsonField(template.periodsConfig, []),
      constraints: parseJsonField(template.constraints, {}),
    },
    slots,
  })
}

export async function POST(request: Request) {
  const context = await getTeamContext(true)

  if ('error' in context) {
    return context.error
  }

  const body = await request.json().catch(() => null)
  const templateId = Number(body?.templateId)
  const weekYear = typeof body?.weekYear === 'string' ? body.weekYear : ''

  if (!templateId || !/^\d{4}-W\d{2}$/.test(weekYear)) {
    return fail('请提供有效的 templateId 和 weekYear', 422, 'INVALID_INPUT')
  }

  const template = await getTemplate(templateId, context.teamId)

  if (!template) {
    return fail('模板不存在', 404, 'TEMPLATE_NOT_FOUND')
  }

  const members = await db
    .select({
      id: schema.users.id,
      displayName: schema.users.displayName,
    })
    .from(schema.teamMembers)
    .innerJoin(schema.users, eq(schema.teamMembers.userId, schema.users.id))
    .where(eq(schema.teamMembers.teamId, context.teamId))
    .orderBy(asc(schema.users.id))

  if (members.length === 0) {
    return fail('当前团队没有成员', 400, 'NO_MEMBERS')
  }

  const stats = await db
    .select({ userId: schema.dutyStats.userId, totalCount: schema.dutyStats.totalCount })
    .from(schema.dutyStats)
    .where(eq(schema.dutyStats.teamId, context.teamId))
  const statsMap = new Map(stats.map((stat) => [stat.userId, stat.totalCount]))
  const availability = await db
    .select({
      userId: schema.availability.userId,
      dayIndex: schema.availability.dayIndex,
      periodIndex: schema.availability.periodIndex,
      preference: schema.availability.preference,
    })
    .from(schema.availability)
    .where(and(eq(schema.availability.templateId, templateId), eq(schema.availability.weekYear, weekYear)))

  const generatedSlots = generateBalancedSchedule({
    members: members.map((member) => ({
      id: member.id,
      displayName: member.displayName,
      totalCount: statsMap.get(member.id) ?? 0,
    })),
    days: parseJsonField(template.daysConfig, []) as ScheduleDay[],
    periods: parseJsonField(template.periodsConfig, []) as SchedulePeriod[],
    availability,
    constraints: parseJsonField(template.constraints, {}) as ScheduleConstraints,
  })

  const existing = await getSchedule(templateId, weekYear)

  if (existing) {
    if (existing.status === 'confirmed') {
      return fail('该周排班已确认，不能覆盖生成', 409, 'SCHEDULE_ALREADY_CONFIRMED')
    }

    await db.delete(schema.schedules).where(eq(schema.schedules.id, existing.id))
  }

  const [schedule] = await db
    .insert(schema.schedules)
    .values({ templateId, weekYear, status: 'draft' })
    .returning()

  if (!schedule) {
    return fail('创建排班失败', 500, 'CREATE_SCHEDULE_FAILED')
  }

  await db.insert(schema.scheduleSlots).values(generatedSlots.map((slot) => ({
    scheduleId: schedule.id,
    userId: slot.userId,
    dayIndex: slot.dayIndex,
    periodIndex: slot.periodIndex,
  })))

  const slots = await getScheduleSlots(schedule.id)

  return ok({ schedule, slots }, 201)
}
