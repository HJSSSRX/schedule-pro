import { alias } from 'drizzle-orm/sqlite-core'
import { and, asc, desc, eq, or } from 'drizzle-orm'
import { db, schema } from '@/db'
import { fail, ok } from '@/lib/api'
import { getCurrentTeamId, getRequestUser, isAdminRole } from '@/lib/request'

const accepterUser = alias(schema.users, 'accepter_user')
const toSlot = alias(schema.scheduleSlots, 'to_slot')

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

async function getSlotInTeam(slotId: number, teamId: number) {
  const [slot] = await db
    .select({
      id: schema.scheduleSlots.id,
      userId: schema.scheduleSlots.userId,
      dayIndex: schema.scheduleSlots.dayIndex,
      periodIndex: schema.scheduleSlots.periodIndex,
      scheduleId: schema.scheduleSlots.scheduleId,
      status: schema.schedules.status,
    })
    .from(schema.scheduleSlots)
    .innerJoin(schema.schedules, eq(schema.scheduleSlots.scheduleId, schema.schedules.id))
    .innerJoin(schema.scheduleTemplates, eq(schema.schedules.templateId, schema.scheduleTemplates.id))
    .where(and(eq(schema.scheduleSlots.id, slotId), eq(schema.scheduleTemplates.teamId, teamId)))
    .limit(1)

  return slot ?? null
}

export async function GET(request: Request) {
  const context = await getTeamContext()

  if ('error' in context) {
    return context.error
  }

  const { searchParams } = new URL(request.url)
  const statusFilter = searchParams.get('status')

  const conditions = []

  if (!isAdminRole(context.requestUser.role)) {
    conditions.push(
      or(
        eq(schema.swapRequests.requesterId, context.requestUser.id),
        eq(schema.swapRequests.accepterId, context.requestUser.id),
      ),
    )
  }

  if (statusFilter) {
    conditions.push(eq(schema.swapRequests.status, statusFilter as typeof schema.swapRequests.$inferSelect['status']))
  }

  const swaps = await db
    .select({
      id: schema.swapRequests.id,
      fromSlotId: schema.swapRequests.fromSlotId,
      requesterId: schema.swapRequests.requesterId,
      toSlotId: schema.swapRequests.toSlotId,
      accepterId: schema.swapRequests.accepterId,
      status: schema.swapRequests.status,
      reason: schema.swapRequests.reason,
      createdAt: schema.swapRequests.createdAt,
      requesterName: schema.users.displayName,
      accepterName: accepterUser.displayName,
      fromDayIndex: schema.scheduleSlots.dayIndex,
      fromPeriodIndex: schema.scheduleSlots.periodIndex,
      toDayIndex: toSlot.dayIndex,
      toPeriodIndex: toSlot.periodIndex,
    })
    .from(schema.swapRequests)
    .innerJoin(schema.users, eq(schema.swapRequests.requesterId, schema.users.id))
    .leftJoin(accepterUser, eq(schema.swapRequests.accepterId, accepterUser.id))
    .innerJoin(schema.scheduleSlots, eq(schema.swapRequests.fromSlotId, schema.scheduleSlots.id))
    .leftJoin(toSlot, eq(schema.swapRequests.toSlotId, toSlot.id))
    .where(and(...conditions))
    .orderBy(desc(schema.swapRequests.createdAt))

  return ok({ swaps })
}

export async function POST(request: Request) {
  const context = await getTeamContext()

  if ('error' in context) {
    return context.error
  }

  const body = await request.json().catch(() => null)
  const fromSlotId = Number(body?.fromSlotId)
  const toSlotId = body?.toSlotId != null ? Number(body.toSlotId) : null
  const reason = typeof body?.reason === 'string' ? body.reason : null

  if (!fromSlotId) {
    return fail('请提供 fromSlotId', 422, 'INVALID_INPUT')
  }

  const fromSlot = await getSlotInTeam(fromSlotId, context.teamId)

  if (!fromSlot) {
    return fail('你的排班时段不存在', 404, 'FROM_SLOT_NOT_FOUND')
  }

  if (fromSlot.status !== 'confirmed') {
    return fail('只能对已确认的排班发起换班', 400, 'SCHEDULE_NOT_CONFIRMED')
  }

  if (fromSlot.userId !== context.requestUser.id) {
    return fail('只能用自己的排班时段发起换班', 403, 'FORBIDDEN')
  }

  if (toSlotId) {
    const toSlot = await getSlotInTeam(toSlotId, context.teamId)

    if (!toSlot) {
      return fail('目标排班时段不存在', 404, 'TO_SLOT_NOT_FOUND')
    }

    if (toSlot.status !== 'confirmed') {
      return fail('目标排班未确认', 400, 'TARGET_SCHEDULE_NOT_CONFIRMED')
    }

    if (!toSlot.userId) {
      return fail('目标时段无人值班', 400, 'TARGET_SLOT_EMPTY')
    }

    if (toSlot.userId === context.requestUser.id) {
      return fail('不能和自己换班', 400, 'SAME_USER')
    }

    const [duplicate] = await db
      .select({ id: schema.swapRequests.id })
      .from(schema.swapRequests)
      .where(
        and(
          eq(schema.swapRequests.fromSlotId, fromSlotId),
          eq(schema.swapRequests.toSlotId, toSlotId),
          eq(schema.swapRequests.requesterId, context.requestUser.id),
          eq(schema.swapRequests.status, 'pending'),
        ),
      )
      .limit(1)

    if (duplicate) {
      return fail('已存在相同的待处理换班请求', 409, 'DUPLICATE_REQUEST')
    }
  }

  const [swap] = await db
    .insert(schema.swapRequests)
    .values({
      fromSlotId,
      requesterId: context.requestUser.id,
      toSlotId,
      reason,
      status: 'pending',
    })
    .returning()

  return ok({ swap }, 201)
}
