import { and, eq } from 'drizzle-orm'
import { db, schema } from '@/db'
import { fail, ok } from '@/lib/api'
import { getCurrentTeamId, getRequestUser, isAdminRole } from '@/lib/request'

async function getAdminTeamContext() {
  const requestUser = getRequestUser()

  if (!requestUser) {
    return { error: fail('未登录', 401, 'UNAUTHENTICATED') }
  }

  if (!isAdminRole(requestUser.role)) {
    return { error: fail('权限不足', 403, 'FORBIDDEN') }
  }

  const teamId = await getCurrentTeamId(requestUser.id)

  if (!teamId) {
    return { error: fail('未找到当前团队', 400, 'TEAM_NOT_FOUND') }
  }

  return { requestUser, teamId }
}

function parseJsonField(value: string | null, fallback: unknown) {
  if (!value) {
    return fallback
  }

  try {
    return JSON.parse(value)
  } catch {
    return fallback
  }
}

async function getTemplate(templateId: number, teamId: number) {
  const [template] = await db
    .select()
    .from(schema.scheduleTemplates)
    .where(and(eq(schema.scheduleTemplates.id, templateId), eq(schema.scheduleTemplates.teamId, teamId)))
    .limit(1)

  return template ?? null
}

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const context = await getAdminTeamContext()

  if ('error' in context) {
    return context.error
  }

  const templateId = Number(params.id)

  if (!templateId) {
    return fail('模板 ID 无效', 422, 'INVALID_TEMPLATE_ID')
  }

  const template = await getTemplate(templateId, context.teamId)

  if (!template) {
    return fail('模板不存在', 404, 'TEMPLATE_NOT_FOUND')
  }

  return ok({
    template: {
      ...template,
      daysConfig: parseJsonField(template.daysConfig, []),
      periodsConfig: parseJsonField(template.periodsConfig, []),
      constraints: parseJsonField(template.constraints, {}),
    },
  })
}

export async function PUT(request: Request, { params }: { params: { id: string } }) {
  const context = await getAdminTeamContext()

  if ('error' in context) {
    return context.error
  }

  const templateId = Number(params.id)

  if (!templateId) {
    return fail('模板 ID 无效', 422, 'INVALID_TEMPLATE_ID')
  }

  const existing = await getTemplate(templateId, context.teamId)

  if (!existing) {
    return fail('模板不存在', 404, 'TEMPLATE_NOT_FOUND')
  }

  const body = await request.json().catch(() => null)

  if (!body) {
    return fail('请求体无效', 422, 'INVALID_BODY')
  }

  const updates: Partial<typeof schema.scheduleTemplates.$inferInsert> = {}

  if (typeof body.name === 'string' && body.name.trim()) {
    updates.name = body.name.trim()
  }

  if (Array.isArray(body.daysConfig) && body.daysConfig.length > 0) {
    updates.daysConfig = JSON.stringify(body.daysConfig)
  }

  if (Array.isArray(body.periodsConfig) && body.periodsConfig.length > 0) {
    updates.periodsConfig = JSON.stringify(body.periodsConfig)
  }

  if (body.constraints && typeof body.constraints === 'object') {
    updates.constraints = JSON.stringify(body.constraints)
  }

  if (['balanced', 'round_robin', 'preference', 'manual'].includes(body.algorithm)) {
    updates.algorithm = body.algorithm
  }

  if (typeof body.isActive === 'boolean') {
    updates.isActive = body.isActive
  }

  if (Object.keys(updates).length > 0) {
    await db
      .update(schema.scheduleTemplates)
      .set(updates)
      .where(and(eq(schema.scheduleTemplates.id, templateId), eq(schema.scheduleTemplates.teamId, context.teamId)))
  }

  const template = await getTemplate(templateId, context.teamId)

  return ok({
    template: template ? {
      ...template,
      daysConfig: parseJsonField(template.daysConfig, []),
      periodsConfig: parseJsonField(template.periodsConfig, []),
      constraints: parseJsonField(template.constraints, {}),
    } : null,
  })
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const context = await getAdminTeamContext()

  if ('error' in context) {
    return context.error
  }

  const templateId = Number(params.id)

  if (!templateId) {
    return fail('模板 ID 无效', 422, 'INVALID_TEMPLATE_ID')
  }

  const existing = await getTemplate(templateId, context.teamId)

  if (!existing) {
    return fail('模板不存在', 404, 'TEMPLATE_NOT_FOUND')
  }

  await db
    .delete(schema.scheduleTemplates)
    .where(and(eq(schema.scheduleTemplates.id, templateId), eq(schema.scheduleTemplates.teamId, context.teamId)))

  return ok({ deleted: true })
}
