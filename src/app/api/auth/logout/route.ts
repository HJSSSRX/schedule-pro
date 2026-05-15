import { ok } from '@/lib/api'
import { AUTH_COOKIE_NAME } from '@/lib/auth'

export async function POST(request: Request) {
  const response = ok({ loggedOut: true })

  response.cookies.set(AUTH_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: (request.headers.get('x-forwarded-proto') ?? 'http') === 'https',
    path: '/',
    maxAge: 0,
  })

  return response
}
