import { cookies } from 'next/headers'
import { eq } from 'drizzle-orm'
import { db, schema } from '@/db'
import { ok, fail } from '@/lib/api'
import { AUTH_COOKIE_NAME, verifyToken } from '@/lib/auth'

export async function GET() {
  const token = cookies().get(AUTH_COOKIE_NAME)?.value

  if (!token) {
    return fail('未登录', 401, 'UNAUTHENTICATED')
  }

  try {
    const payload = await verifyToken(token)
    const [user] = await db.select({
      id: schema.users.id,
      username: schema.users.username,
      displayName: schema.users.displayName,
      role: schema.users.role,
      createdAt: schema.users.createdAt,
    }).from(schema.users).where(eq(schema.users.id, payload.userId)).limit(1)

    if (!user) {
      return fail('用户不存在', 401, 'USER_NOT_FOUND')
    }

    return ok({ user })
  } catch {
    return fail('登录已过期', 401, 'AUTH_EXPIRED')
  }
}
