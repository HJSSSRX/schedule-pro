import bcrypt from 'bcryptjs'
import { and, eq } from 'drizzle-orm'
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

async function getTeamMember(userId: number, teamId: number) {
  const [member] = await db
    .select({
      id: schema.users.id,
      username: schema.users.username,
      displayName: schema.users.displayName,
      role: schema.users.role,
      teamRole: schema.teamMembers.role,
    })
    .from(schema.teamMembers)
    .innerJoin(schema.users, eq(schema.teamMembers.userId, schema.users.id))
    .where(and(eq(schema.teamMembers.teamId, teamId), eq(schema.teamMembers.userId, userId)))
    .limit(1)

  return member ?? null
}

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const context = await getAdminTeamContext()

  if ('error' in context) {
    return context.error
  }

  const userId = Number(params.id)

  if (!userId) {
    return fail('成员 ID 无效', 422, 'INVALID_USER_ID')
  }

  const member = await getTeamMember(userId, context.teamId)

  if (!member) {
    return fail('成员不存在', 404, 'USER_NOT_FOUND')
  }

  return ok({ member })
}

export async function PUT(request: Request, { params }: { params: { id: string } }) {
  const context = await getAdminTeamContext()

  if ('error' in context) {
    return context.error
  }

  const userId = Number(params.id)

  if (!userId) {
    return fail('成员 ID 无效', 422, 'INVALID_USER_ID')
  }

  const member = await getTeamMember(userId, context.teamId)

  if (!member) {
    return fail('成员不存在', 404, 'USER_NOT_FOUND')
  }

  const body = await request.json().catch(() => null)

  if (!body) {
    return fail('请求体无效', 422, 'INVALID_BODY')
  }

  const updates: Partial<typeof schema.users.$inferInsert> = {}

  if (typeof body.displayName === 'string' && body.displayName.trim()) {
    updates.displayName = body.displayName.trim()
  }

  if (typeof body.password === 'string' && body.password.length > 0) {
    if (body.password.length < 8) {
      return fail('密码至少需要 8 个字符', 422, 'PASSWORD_TOO_SHORT')
    }

    updates.passwordHash = await bcrypt.hash(body.password, 10)
  }

  const nextTeamRole = body.role === 'admin' ? 'admin' : body.role === 'member' ? 'member' : undefined

  if (nextTeamRole) {
    updates.role = nextTeamRole === 'admin' ? 'admin' : 'member'
  }

  if (Object.keys(updates).length > 0) {
    await db.update(schema.users).set(updates).where(eq(schema.users.id, userId))
  }

  if (nextTeamRole) {
    await db
      .update(schema.teamMembers)
      .set({ role: nextTeamRole })
      .where(and(eq(schema.teamMembers.teamId, context.teamId), eq(schema.teamMembers.userId, userId)))
  }

  const updated = await getTeamMember(userId, context.teamId)

  return ok({ member: updated })
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const context = await getAdminTeamContext()

  if ('error' in context) {
    return context.error
  }

  const userId = Number(params.id)

  if (!userId) {
    return fail('成员 ID 无效', 422, 'INVALID_USER_ID')
  }

  if (userId === context.requestUser.id) {
    return fail('不能删除当前登录账号', 400, 'CANNOT_DELETE_SELF')
  }

  const member = await getTeamMember(userId, context.teamId)

  if (!member) {
    return fail('成员不存在', 404, 'USER_NOT_FOUND')
  }

  if (member.role === 'super_admin') {
    return fail('不能删除超级管理员', 400, 'CANNOT_DELETE_SUPER_ADMIN')
  }

  await db.delete(schema.users).where(eq(schema.users.id, userId))

  return ok({ deleted: true })
}
