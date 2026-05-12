import { and, asc, eq } from 'drizzle-orm'
import { db, schema } from '@/db'
import { fail, ok } from '@/lib/api'
import { getCurrentTeamId, getRequestUser, isAdminRole } from '@/lib/request'

export async function GET() {
  const requestUser = getRequestUser()

  if (!requestUser) {
    return fail('未登录', 401, 'UNAUTHENTICATED')
  }

  if (!isAdminRole(requestUser.role)) {
    return fail('权限不足', 403, 'FORBIDDEN')
  }

  const teamId = await getCurrentTeamId(requestUser.id)

  if (!teamId) {
    return fail('未找到当前团队', 400, 'TEAM_NOT_FOUND')
  }

  const stats = await db
    .select({
      userId: schema.users.id,
      username: schema.users.username,
      displayName: schema.users.displayName,
      totalCount: schema.dutyStats.totalCount,
      lastUpdated: schema.dutyStats.lastUpdated,
    })
    .from(schema.teamMembers)
    .innerJoin(schema.users, eq(schema.teamMembers.userId, schema.users.id))
    .leftJoin(schema.dutyStats, and(eq(schema.dutyStats.userId, schema.users.id), eq(schema.dutyStats.teamId, teamId)))
    .where(eq(schema.teamMembers.teamId, teamId))
    .orderBy(asc(schema.users.id))

  return ok({
    stats: stats.map((stat) => ({
      ...stat,
      totalCount: stat.totalCount ?? 0,
    })),
  })
}
