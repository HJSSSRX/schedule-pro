import { and, eq, or } from 'drizzle-orm'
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

async function getSwapInTeam(swapId: number, teamId: number) {
  const [swap] = await db
    .select({
      id: schema.swapRequests.id,
      fromSlotId: schema.swapRequests.fromSlotId,
      requesterId: schema.swapRequests.requesterId,
      toSlotId: schema.swapRequests.toSlotId,
      accepterId: schema.swapRequests.accepterId,
      status: schema.swapRequests.status,
      reason: schema.swapRequests.reason,
      createdAt: schema.swapRequests.createdAt,
    })
    .from(schema.swapRequests)
    .innerJoin(schema.scheduleSlots, eq(schema.swapRequests.fromSlotId, schema.scheduleSlots.id))
    .innerJoin(schema.schedules, eq(schema.scheduleSlots.scheduleId, schema.schedules.id))
    .innerJoin(schema.scheduleTemplates, eq(schema.schedules.templateId, schema.scheduleTemplates.id))
    .where(and(eq(schema.swapRequests.id, swapId), eq(schema.scheduleTemplates.teamId, teamId)))
    .limit(1)

  return swap ?? null
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const context = await getTeamContext()

  if ('error' in context) {
    return context.error
  }

  const { id } = await params
  const swapId = Number(id)

  if (!swapId) {
    return fail('无效的换班请求 ID', 422, 'INVALID_ID')
  }

  const body = await request.json().catch(() => null)
  const action = typeof body?.action === 'string' ? body.action : ''

  if (!['accept', 'approve', 'reject'].includes(action)) {
    return fail('请提供有效的 action (accept | approve | reject)', 422, 'INVALID_ACTION')
  }

  const swap = await getSwapInTeam(swapId, context.teamId)

  if (!swap) {
    return fail('换班请求不存在', 404, 'SWAP_NOT_FOUND')
  }

  if (swap.status !== 'pending') {
    return fail('该换班请求已被处理', 400, 'ALREADY_RESOLVED')
  }

  if (action === 'accept') {
    if (!swap.toSlotId || swap.accepterId !== context.requestUser.id) {
      return fail('只有目标成员可以接受换班', 403, 'FORBIDDEN')
    }

    const now = new Date().toISOString()

    await db.batch([
      db
        .update(schema.scheduleSlots)
        .set({ userId: swap.accepterId })
        .where(eq(schema.scheduleSlots.id, swap.fromSlotId)),
      db
        .update(schema.scheduleSlots)
        .set({ userId: swap.requesterId })
        .where(eq(schema.scheduleSlots.id, swap.toSlotId)),
      db
        .update(schema.swapRequests)
        .set({ status: 'accepted', resolvedAt: now })
        .where(eq(schema.swapRequests.id, swapId)),
    ])

    return ok({ status: 'accepted' })
  }

  if (action === 'approve') {
    if (!isAdminRole(context.requestUser.role)) {
      return fail('只有管理员可以审批换班', 403, 'FORBIDDEN')
    }

    if (!swap.toSlotId) {
      return fail('无法审批未指定目标的换班请求', 400, 'NO_TARGET_SLOT')
    }

    const [fromSlot, toSlot] = await Promise.all([
      db.select({ userId: schema.scheduleSlots.userId })
        .from(schema.scheduleSlots)
        .where(eq(schema.scheduleSlots.id, swap.fromSlotId))
        .limit(1),
      db.select({ userId: schema.scheduleSlots.userId })
        .from(schema.scheduleSlots)
        .where(eq(schema.scheduleSlots.id, swap.toSlotId))
        .limit(1),
    ])

    if (!fromSlot[0] || !toSlot[0]) {
      return fail('排班时段已失效', 400, 'SLOT_GONE')
    }

    const now = new Date().toISOString()

    await db.batch([
      db
        .update(schema.scheduleSlots)
        .set({ userId: toSlot[0].userId })
        .where(eq(schema.scheduleSlots.id, swap.fromSlotId)),
      db
        .update(schema.scheduleSlots)
        .set({ userId: fromSlot[0].userId })
        .where(eq(schema.scheduleSlots.id, swap.toSlotId)),
      db
        .update(schema.swapRequests)
        .set({ status: 'approved', approvedBy: context.requestUser.id, resolvedAt: now })
        .where(eq(schema.swapRequests.id, swapId)),
    ])

    return ok({ status: 'approved' })
  }

  if (action === 'reject') {
    const isRequester = swap.requesterId === context.requestUser.id
    const isTarget = swap.toSlotId ? false : false
    const isAdmin = isAdminRole(context.requestUser.role)

    if (!isAdmin && swap.accepterId !== context.requestUser.id && swap.requesterId !== context.requestUser.id) {
      return fail('无权拒绝此换班请求', 403, 'FORBIDDEN')
    }

    const now = new Date().toISOString()

    await db
      .update(schema.swapRequests)
      .set({ status: 'rejected', resolvedAt: now })
      .where(eq(schema.swapRequests.id, swapId))

    return ok({ status: 'rejected' })
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const context = await getTeamContext()

  if ('error' in context) {
    return context.error
  }

  const { id } = await params
  const swapId = Number(id)

  if (!swapId) {
    return fail('无效的换班请求 ID', 422, 'INVALID_ID')
  }

  const swap = await getSwapInTeam(swapId, context.teamId)

  if (!swap) {
    return fail('换班请求不存在', 404, 'SWAP_NOT_FOUND')
  }

  if (swap.requesterId !== context.requestUser.id && !isAdminRole(context.requestUser.role)) {
    return fail('只有发起者或管理员可以取消换班', 403, 'FORBIDDEN')
  }

  if (swap.status !== 'pending') {
    return fail('只能取消待处理的换班请求', 400, 'ALREADY_RESOLVED')
  }

  await db
    .update(schema.swapRequests)
    .set({ status: 'cancelled', resolvedAt: new Date().toISOString() })
    .where(eq(schema.swapRequests.id, swapId))

  return ok({ status: 'cancelled' })
}
