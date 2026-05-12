import { asc, eq } from 'drizzle-orm'
import { db, schema } from '@/db'
import { fail, ok } from '@/lib/api'
import { getCurrentTeamId, getRequestUser, isAdminRole } from '@/lib/request'

async function getTeamContext(requireAdmin = false) {
  const requestUser = getRequestUser()

  if (!requestUser) {
    return { error: fail('未登录', 401, 'UNAUTHENTICATED') }
  }

  if (requireAdmin && !isAdminRole(requestUser.role)) {
    return { error: fail('权限不足', 403, 'FORBIDDEN') }
  }

  const teamId = await getCurrentTeamId(requestUser.id)

  if (!teamId) {
    return { error: fail('未找到当前团队', 400, 'TEAM_NOT_FOUND') }
  }

  return { requestUser, teamId }
}

function parseJsonField(value: unknown, fallback: unknown) {
  if (typeof value === 'string') {
    try {
      return JSON.parse(value)
    } catch {
      return fallback
    }
  }

  return value ?? fallback
}

export async function GET() {
  const context = await getTeamContext()

  if ('error' in context) {
    return context.error
  }

  const templates = await db
    .select()
    .from(schema.scheduleTemplates)
    .where(eq(schema.scheduleTemplates.teamId, context.teamId))
    .orderBy(asc(schema.scheduleTemplates.id))

  return ok({
    templates: templates.map((template) => ({
      ...template,
      daysConfig: parseJsonField(template.daysConfig, []),
      periodsConfig: parseJsonField(template.periodsConfig, []),
      constraints: parseJsonField(template.constraints, {}),
    })),
  })
}

export async function POST(request: Request) {
  const context = await getTeamContext(true)

  if ('error' in context) {
    return context.error
  }

  const body = await request.json().catch(() => null)

  if (!body || typeof body.name !== 'string') {
    return fail('请提供模板名称', 422, 'INVALID_BODY')
  }

  const name = body.name.trim()
  const daysConfig = Array.isArray(body.daysConfig) ? body.daysConfig : []
  const periodsConfig = Array.isArray(body.periodsConfig) ? body.periodsConfig : []
  const constraints = body.constraints && typeof body.constraints === 'object' ? body.constraints : {}
  const algorithm = ['balanced', 'round_robin', 'preference', 'manual'].includes(body.algorithm)
    ? body.algorithm
    : 'balanced'

  if (!name) {
    return fail('模板名称不能为空', 422, 'NAME_REQUIRED')
  }

  if (daysConfig.length === 0 || periodsConfig.length === 0) {
    return fail('请至少配置 1 天和 1 个时段', 422, 'INVALID_TEMPLATE_CONFIG')
  }

  const [template] = await db
    .insert(schema.scheduleTemplates)
    .values({
      teamId: context.teamId,
      name,
      daysConfig: JSON.stringify(daysConfig),
      periodsConfig: JSON.stringify(periodsConfig),
      constraints: JSON.stringify(constraints),
      algorithm,
      isActive: body.isActive !== false,
    })
    .returning()

  if (!template) {
    return fail('创建模板失败', 500, 'CREATE_TEMPLATE_FAILED')
  }

  return ok({
    template: {
      ...template,
      daysConfig,
      periodsConfig,
      constraints,
    },
  }, 201)
}
