export const AUTH_COOKIE_NAME = 'schedule_pro_token'
export const AUTH_EXPIRES_SECONDS = 60 * 60 * 24 * 7

type TokenPayload = {
  userId: number
  role: 'super_admin' | 'admin' | 'member'
}

type JwtPayload = TokenPayload & {
  iat: number
  exp: number
}

function getSecretKey() {
  const secret = process.env.JWT_SECRET ?? 'local-dev-secret-32chars-minimum!!'

  if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is required in production')
  }

  return new TextEncoder().encode(secret)
}

function base64UrlEncode(input: string | Uint8Array) {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input
  let binary = ''

  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }

  return btoa(binary)
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
}

function base64UrlDecode(input: string) {
  const normalized = input.replaceAll('-', '+').replaceAll('_', '/')
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=')
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)

  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }

  return bytes
}

async function getHmacKey(usages: KeyUsage[]) {
  return crypto.subtle.importKey(
    'raw',
    getSecretKey(),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    usages,
  )
}

export async function signToken(payload: TokenPayload) {
  const now = Math.floor(Date.now() / 1000)
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const body = base64UrlEncode(JSON.stringify({
    ...payload,
    iat: now,
    exp: now + AUTH_EXPIRES_SECONDS,
  }))
  const data = `${header}.${body}`
  const key = await getHmacKey(['sign'])
  const signature = new Uint8Array(await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(data),
  ))

  return `${data}.${base64UrlEncode(signature)}`
}

export async function verifyToken(token: string) {
  const [header, body, signature] = token.split('.')

  if (!header || !body || !signature) {
    throw new Error('Invalid token')
  }

  const data = `${header}.${body}`
  const key = await getHmacKey(['verify'])
  const valid = await crypto.subtle.verify(
    'HMAC',
    key,
    base64UrlDecode(signature),
    new TextEncoder().encode(data),
  )

  if (!valid) {
    throw new Error('Invalid token signature')
  }

  const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(body))) as JwtPayload

  if (!payload.userId || !payload.role || !payload.exp) {
    throw new Error('Invalid token payload')
  }

  if (payload.exp < Math.floor(Date.now() / 1000)) {
    throw new Error('Token expired')
  }

  return {
    userId: Number(payload.userId),
    role: payload.role,
  }
}
