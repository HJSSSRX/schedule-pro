import bcrypt from 'bcryptjs'
import { eq } from 'drizzle-orm'
import { db, schema } from '@/db'
import { ok, fail } from '@/lib/api'
import { AUTH_COOKIE_NAME, signToken } from '@/lib/auth'

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)

  if (!body || typeof body.username !== 'string' || typeof body.password !== 'string') {
    return fail('请提供 username 和 password', 422, 'INVALID_BODY')
  }

  const username = body.username.trim()
  const password = body.password

  const [user] = await db.select().from(schema.users).where(eq(schema.users.username, username)).limit(1)

  if (!user) {
    return fail('用户名或密码错误', 401, 'INVALID_CREDENTIALS')
  }

  const passwordValid = await bcrypt.compare(password, user.passwordHash)

  if (!passwordValid) {
    return fail('用户名或密码错误', 401, 'INVALID_CREDENTIALS')
  }

  const token = await signToken({ userId: user.id, role: user.role })
  const response = ok({
    user: {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      role: user.role,
    },
  })

  response.cookies.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: (request.headers.get('x-forwarded-proto') ?? 'http') === 'https',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  })

  return response
}
