import { and, asc, eq } from 'drizzle-orm'
import { db, schema } from '@/db'
import { fail, ok } from '@/lib/api'
import { getCurrentTeamId, getRequestUser, isAdminRole } from '@/lib/request'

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

function parseJsonArray(value: string) {
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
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

async function isTeamMember(userId: number, teamId: number) {
  const [member] = await db
    .select({ id: schema.teamMembers.id })
    .from(schema.teamMembers)
    .where(and(eq(schema.teamMembers.userId, userId), eq(schema.teamMembers.teamId, teamId)))
    .limit(1)

  return Boolean(member)
}

function getTargetUserId(requestUser: { id: number; role: string }, value: unknown) {
  const targetUserId = Number(value)

  if (!targetUserId || targetUserId === requestUser.id) {
    return requestUser.id
  }

  if (!isAdminRole(requestUser.role)) {
    return null
  }

  return targetUserId
}

export async function GET(request: Request) {
  const context = await getTeamContext()

  if ('error' in context) {
    return context.error
  }

  const { searchParams } = new URL(request.url)
  const templateId = Number(searchParams.get('templateId'))
  const weekYear = searchParams.get('weekYear') ?? ''
  const targetUserId = getTargetUserId(context.requestUser, searchParams.get('userId'))

  if (!templateId || !/^\d{4}-W\d{2}$/.test(weekYear)) {
    return fail('请提供有效的 templateId 和 weekYear', 422, 'INVALID_QUERY')
  }

  if (!targetUserId) {
    return fail('权限不足', 403, 'FORBIDDEN')
  }

  const template = await getTemplate(templateId, context.teamId)

  if (!template) {
    return fail('模板不存在', 404, 'TEMPLATE_NOT_FOUND')
  }

  const memberExists = await isTeamMember(targetUserId, context.teamId)

  if (!memberExists) {
    return fail('成员不属于当前团队', 404, 'MEMBER_NOT_FOUND')
  }

  const slots = await db
    .select({
      dayIndex: schema.availability.dayIndex,
      periodIndex: schema.availability.periodIndex,
      preference: schema.availability.preference,
    })
    .from(schema.availability)
    .where(and(
      eq(schema.availability.userId, targetUserId),
      eq(schema.availability.templateId, templateId),
      eq(schema.availability.weekYear, weekYear),
    ))
    .orderBy(asc(schema.availability.dayIndex), asc(schema.availability.periodIndex))

  return ok({ slots })
}

export async function PUT(request: Request) {
  const context = await getTeamContext()

  if ('error' in context) {
    return context.error
  }

  const body = await request.json().catch(() => null)

  if (!body || !Array.isArray(body.slots)) {
    return fail('请求体无效', 422, 'INVALID_BODY')
  }

  const templateId = Number(body.templateId)
  const weekYear = typeof body.weekYear === 'string' ? body.weekYear : ''
  const targetUserId = getTargetUserId(context.requestUser, body.userId)

  if (!templateId || !/^\d{4}-W\d{2}$/.test(weekYear)) {
    return fail('请提供有效的 templateId 和 weekYear', 422, 'INVALID_INPUT')
  }

  if (!targetUserId) {
    return fail('权限不足', 403, 'FORBIDDEN')
  }

  const template = await getTemplate(templateId, context.teamId)

  if (!template) {
    return fail('模板不存在', 404, 'TEMPLATE_NOT_FOUND')
  }

  const memberExists = await isTeamMember(targetUserId, context.teamId)

  if (!memberExists) {
    return fail('成员不属于当前团队', 404, 'MEMBER_NOT_FOUND')
  }

  const daysConfig = parseJsonArray(template.daysConfig)
  const periodsConfig = parseJsonArray(template.periodsConfig)
  const validDayIndexes = new Set(daysConfig.map((day) => Number(day.index)))
  const validPeriodIndexes = new Set(periodsConfig.map((period) => Number(period.index)))
  const normalizedSlots = new Map<string, { dayIndex: number; periodIndex: number; preference: number }>()

  for (const slot of body.slots) {
    const dayIndex = Number(slot?.dayIndex)
    const periodIndex = Number(slot?.periodIndex)
    const preference = Number(slot?.preference)

    if (!validDayIndexes.has(dayIndex) || !validPeriodIndexes.has(periodIndex) || ![1, 2, 3].includes(preference)) {
      return fail('空闲状态包含无效时段或偏好值', 422, 'INVALID_SLOT')
    }

    normalizedSlots.set(`${dayIndex}:${periodIndex}`, { dayIndex, periodIndex, preference })
  }

  await db.delete(schema.availability).where(and(
    eq(schema.availability.userId, targetUserId),
    eq(schema.availability.templateId, templateId),
    eq(schema.availability.weekYear, weekYear),
  ))

  const values = Array.from(normalizedSlots.values()).map((slot) => ({
    userId: targetUserId,
    templateId,
    weekYear,
    dayIndex: slot.dayIndex,
    periodIndex: slot.periodIndex,
    preference: slot.preference,
  }))

  if (values.length > 0) {
    await db.insert(schema.availability).values(values)
  }

  return ok({ saved: true, count: values.length })
}
