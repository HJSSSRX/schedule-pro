import { NextRequest, NextResponse } from 'next/server'
import { AUTH_COOKIE_NAME, verifyToken } from '@/lib/auth'

const PUBLIC_PATHS = [
  '/',
  '/login',
  '/setup',
  '/api/setup',
  '/api/auth/login',
  '/api/auth/logout',
  '/_next',
  '/favicon.ico',
]

function isPublicPath(pathname: string) {
  return PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))
}

function unauthenticated(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json(
      { ok: false, error: '未登录', code: 'UNAUTHENTICATED' },
      { status: 401 },
    )
  }

  return NextResponse.redirect(new URL('/login', request.url))
}

function forbidden(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json(
      { ok: false, error: '权限不足', code: 'FORBIDDEN' },
      { status: 403 },
    )
  }

  return NextResponse.redirect(new URL('/dashboard', request.url))
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (isPublicPath(pathname)) {
    return NextResponse.next()
  }

  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value

  if (!token) {
    return unauthenticated(request)
  }

  try {
    const payload = await verifyToken(token)

    if (pathname.startsWith('/admin') && payload.role === 'member') {
      return forbidden(request)
    }

    const headers = new Headers(request.headers)
    headers.set('x-user-id', String(payload.userId))
    headers.set('x-user-role', payload.role)

    return NextResponse.next({ request: { headers } })
  } catch {
    return unauthenticated(request)
  }
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
