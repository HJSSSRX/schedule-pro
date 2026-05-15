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
  const teamId = Number(body?.teamId)

  if (!teamId) {
    return fail('请提供 teamId', 422, 'INVALID_TEAM_ID')
  }

  const [member] = await db
    .select({ id: schema.teamMembers.id })
    .from(schema.teamMembers)
    .where(
      and(
        eq(schema.teamMembers.teamId, teamId),
        eq(schema.teamMembers.userId, requestUser.id),
      ),
    )
    .limit(1)

  if (!member) {
    return fail('你不是该团队的成员', 403, 'NOT_MEMBER')
  }

  const response = ok({ teamId })

  response.cookies.set('current_team_id', String(teamId), {
    httpOnly: true,
    sameSite: 'lax',
    secure: (request.headers.get('x-forwarded-proto') ?? 'http') === 'https',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  })

  return response
}
