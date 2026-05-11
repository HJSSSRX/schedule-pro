import { cookies, headers } from 'next/headers'
import { eq } from 'drizzle-orm'
import { db, schema } from '@/db'

type RequestUser = {
  id: number
  role: 'super_admin' | 'admin' | 'member'
}

export function getRequestUser(): RequestUser | null {
  const headerStore = headers()
  const userId = Number(headerStore.get('x-user-id'))
  const role = headerStore.get('x-user-role') as RequestUser['role'] | null

  if (!userId || !role) {
    return null
  }

  return { id: userId, role }
}

export function isAdminRole(role: string) {
  return role === 'super_admin' || role === 'admin'
}

export async function getCurrentTeamId(userId: number) {
  const currentTeamId = Number(cookies().get('current_team_id')?.value)

  if (currentTeamId) {
    return currentTeamId
  }

  const [membership] = await db
    .select({ teamId: schema.teamMembers.teamId })
    .from(schema.teamMembers)
    .where(eq(schema.teamMembers.userId, userId))
    .limit(1)

  return membership?.teamId ?? null
}
