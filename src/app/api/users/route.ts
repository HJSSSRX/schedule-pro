import bcrypt from 'bcryptjs'
import { asc, eq } from 'drizzle-orm'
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

export async function GET() {
  const context = await getAdminTeamContext()

  if ('error' in context) {
    return context.error
  }

  const members = await db
    .select({
      id: schema.users.id,
      username: schema.users.username,
      displayName: schema.users.displayName,
      role: schema.users.role,
      teamRole: schema.teamMembers.role,
      joinedAt: schema.teamMembers.joinedAt,
    })
    .from(schema.teamMembers)
    .innerJoin(schema.users, eq(schema.teamMembers.userId, schema.users.id))
    .where(eq(schema.teamMembers.teamId, context.teamId))
    .orderBy(asc(schema.users.id))

  return ok({ members })
}

export async function POST(request: Request) {
  const context = await getAdminTeamContext()

  if ('error' in context) {
    return context.error
  }

  const body = await request.json().catch(() => null)

  if (!body || typeof body.username !== 'string' || typeof body.password !== 'string') {
    return fail('请提供 username 和 password', 422, 'INVALID_BODY')
  }

  const username = body.username.trim()
  const password = body.password
  const displayName = typeof body.displayName === 'string' && body.displayName.trim()
    ? body.displayName.trim()
    : username
  const teamRole = body.role === 'admin' ? 'admin' : 'member'
  const globalRole = teamRole === 'admin' ? 'admin' : 'member'

  if (username.length < 3) {
    return fail('用户名至少需要 3 个字符', 422, 'USERNAME_TOO_SHORT')
  }

  if (password.length < 8) {
    return fail('密码至少需要 8 个字符', 422, 'PASSWORD_TOO_SHORT')
  }

  const existing = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.username, username)).limit(1)

  if (existing.length > 0) {
    return fail('用户名已存在', 409, 'USERNAME_EXISTS')
  }

  const passwordHash = await bcrypt.hash(password, 10)
  const [user] = await db
    .insert(schema.users)
    .values({ username, passwordHash, displayName, role: globalRole })
    .returning({
      id: schema.users.id,
      username: schema.users.username,
      displayName: schema.users.displayName,
      role: schema.users.role,
    })

  if (!user) {
    return fail('创建成员失败', 500, 'CREATE_USER_FAILED')
  }

  await db.insert(schema.teamMembers).values({
    teamId: context.teamId,
    userId: user.id,
    role: teamRole,
  })

  await db.insert(schema.dutyStats).values({
    teamId: context.teamId,
    userId: user.id,
    totalCount: 0,
  })

  return ok({ member: { ...user, teamRole } }, 201)
}
