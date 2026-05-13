import { eq } from 'drizzle-orm'
import { db, schema } from '@/db'
import { fail, ok } from '@/lib/api'
import { getCurrentTeamId, getRequestUser } from '@/lib/request'

function randomInviteCode() {
  return Math.random().toString(36).slice(2, 8).toUpperCase()
}

export async function GET(_request: Request) {
  const requestUser = getRequestUser()

  if (!requestUser) {
    return fail('未登录', 401, 'UNAUTHENTICATED')
  }

  const memberships = await db
    .select({
      id: schema.teams.id,
      name: schema.teams.name,
      role: schema.teamMembers.role,
      joinedAt: schema.teamMembers.joinedAt,
    })
    .from(schema.teamMembers)
    .innerJoin(schema.teams, eq(schema.teamMembers.teamId, schema.teams.id))
    .where(eq(schema.teamMembers.userId, requestUser.id))

  return ok({ teams: memberships })
}

export async function POST(request: Request) {
  const requestUser = getRequestUser()

  if (!requestUser) {
    return fail('未登录', 401, 'UNAUTHENTICATED')
  }

  const body = await request.json().catch(() => null)
  const name = typeof body?.name === 'string' ? body.name.trim() : ''

  if (!name || name.length < 2) {
    return fail('团队名称至少需要 2 个字符', 422, 'INVALID_NAME')
  }

  const inviteCode = randomInviteCode()

  const [team] = await db.insert(schema.teams).values({
    name,
    inviteCode,
    createdBy: requestUser.id,
  }).returning({
    id: schema.teams.id,
    name: schema.teams.name,
    inviteCode: schema.teams.inviteCode,
    createdAt: schema.teams.createdAt,
  })

  if (!team) {
    return fail('创建团队失败', 500, 'CREATE_TEAM_FAILED')
  }

  await db.insert(schema.teamMembers).values({
    teamId: team.id,
    userId: requestUser.id,
    role: 'admin',
  })

  return ok({ team }, 201)
}
