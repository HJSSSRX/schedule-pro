import { and, eq } from 'drizzle-orm'
import { db, schema } from '@/db'
import { fail, ok } from '@/lib/api'
import { getRequestUser } from '@/lib/request'

export async function POST(request: Request) {
  const requestUser = getRequestUser()

  if (!requestUser) {
    return fail('未登录', 401, 'UNAUTHENTICATED')
  }

  const body = await request.json().catch(() => null)
  const inviteCode = typeof body?.inviteCode === 'string' ? body.inviteCode.trim().toUpperCase() : ''

  if (!inviteCode) {
    return fail('请提供邀请码', 422, 'INVALID_INVITE_CODE')
  }

  const [team] = await db
    .select({ id: schema.teams.id, name: schema.teams.name })
    .from(schema.teams)
    .where(eq(schema.teams.inviteCode, inviteCode))
    .limit(1)

  if (!team) {
    return fail('邀请码无效，团队不存在', 404, 'TEAM_NOT_FOUND')
  }

  const [existing] = await db
    .select({ id: schema.teamMembers.id })
    .from(schema.teamMembers)
    .where(
      and(
        eq(schema.teamMembers.teamId, team.id),
        eq(schema.teamMembers.userId, requestUser.id),
      ),
    )
    .limit(1)

  if (existing) {
    return fail('你已经是该团队的成员', 409, 'ALREADY_MEMBER')
  }

  await db.insert(schema.teamMembers).values({
    teamId: team.id,
    userId: requestUser.id,
    role: 'member',
  })

  return ok({ team: { id: team.id, name: team.name } })
}
