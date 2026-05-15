import bcrypt from 'bcryptjs'
import { db, schema } from '@/db'
import { ok, fail } from '@/lib/api'
import { AUTH_COOKIE_NAME, signToken } from '@/lib/auth'

const DEFAULT_DAYS_CONFIG = [
  { index: 0, label: '周一' },
  { index: 1, label: '周二' },
  { index: 2, label: '周三' },
  { index: 3, label: '周四' },
  { index: 4, label: '周五' },
]

const DEFAULT_PERIODS_CONFIG = [
  { index: 0, label: '第一节大课', startTime: '08:00', endTime: '09:40' },
  { index: 1, label: '第二节大课', startTime: '10:00', endTime: '11:40' },
  { index: 2, label: '中午', startTime: '12:00', endTime: '14:00' },
  { index: 3, label: '第三节大课', startTime: '14:00', endTime: '15:40' },
  { index: 4, label: '第四节大课', startTime: '16:00', endTime: '17:40' },
  { index: 5, label: '晚休息', startTime: '17:40', endTime: '19:00' },
  { index: 6, label: '晚自习', startTime: '19:00', endTime: '21:00' },
]

function randomInviteCode() {
  return Math.random().toString(36).slice(2, 8).toUpperCase()
}

export async function POST(request: Request) {
  const existingUsers = await db.select({ id: schema.users.id }).from(schema.users).limit(1)

  if (existingUsers.length > 0) {
    return fail('系统已经初始化', 403, 'SETUP_DISABLED')
  }

  const body = await request.json().catch(() => null)

  if (!body || typeof body.username !== 'string' || typeof body.password !== 'string') {
    return fail('请提供 username 和 password', 422, 'INVALID_BODY')
  }

  const username = body.username.trim()
  const password = body.password
  const displayName = typeof body.displayName === 'string' && body.displayName.trim()
    ? body.displayName.trim()
    : '管理员'
  const teamName = typeof body.teamName === 'string' && body.teamName.trim()
    ? body.teamName.trim()
    : '我的团队'

  if (username.length < 3) {
    return fail('用户名至少需要 3 个字符', 422, 'USERNAME_TOO_SHORT')
  }

  if (password.length < 8) {
    return fail('密码至少需要 8 个字符', 422, 'PASSWORD_TOO_SHORT')
  }

  const passwordHash = await bcrypt.hash(password, 10)
  const [user] = await db.insert(schema.users).values({
    username,
    passwordHash,
    displayName,
    role: 'super_admin',
  }).returning({
    id: schema.users.id,
    username: schema.users.username,
    displayName: schema.users.displayName,
    role: schema.users.role,
  })

  if (!user) {
    return fail('创建管理员失败', 500, 'CREATE_USER_FAILED')
  }

  const [team] = await db.insert(schema.teams).values({
    name: teamName,
    inviteCode: randomInviteCode(),
    createdBy: user.id,
  }).returning({
    id: schema.teams.id,
    name: schema.teams.name,
    inviteCode: schema.teams.inviteCode,
  })

  if (!team) {
    return fail('创建默认团队失败', 500, 'CREATE_TEAM_FAILED')
  }

  await db.insert(schema.teamMembers).values({
    teamId: team.id,
    userId: user.id,
    role: 'admin',
  })

  await db.insert(schema.scheduleTemplates).values({
    teamId: team.id,
    name: '日常值班',
    daysConfig: JSON.stringify(DEFAULT_DAYS_CONFIG),
    periodsConfig: JSON.stringify(DEFAULT_PERIODS_CONFIG),
    constraints: JSON.stringify({ maxPerDay: 2, maxPerWeek: 10 }),
    algorithm: 'balanced',
  })

  const token = await signToken({ userId: user.id, role: user.role })
  const response = ok({ user, team }, 201)

  response.cookies.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: (request.headers.get('x-forwarded-proto') ?? 'http') === 'https',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  })

  response.cookies.set('current_team_id', String(team.id), {
    httpOnly: true,
    sameSite: 'lax',
    secure: (request.headers.get('x-forwarded-proto') ?? 'http') === 'https',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  })

  return response
}
