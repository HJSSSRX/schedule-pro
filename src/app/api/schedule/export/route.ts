import { eq } from 'drizzle-orm'
import { db, schema } from '@/db'
import { fail } from '@/lib/api'
import { getRequestUser } from '@/lib/request'

export async function GET(request: Request) {
  const requestUser = getRequestUser()

  if (!requestUser) {
    return fail('未登录', 401, 'UNAUTHENTICATED')
  }

  const { searchParams } = new URL(request.url)
  const scheduleId = Number(searchParams.get('scheduleId'))

  if (!scheduleId) {
    return fail('请提供 scheduleId', 422, 'INVALID_SCHEDULE_ID')
  }

  const [schedule] = await db
    .select({
      id: schema.schedules.id,
      weekYear: schema.schedules.weekYear,
      status: schema.schedules.status,
      templateName: schema.scheduleTemplates.name,
      daysConfig: schema.scheduleTemplates.daysConfig,
      periodsConfig: schema.scheduleTemplates.periodsConfig,
    })
    .from(schema.schedules)
    .innerJoin(schema.scheduleTemplates, eq(schema.schedules.templateId, schema.scheduleTemplates.id))
    .where(eq(schema.schedules.id, scheduleId))
    .limit(1)

  if (!schedule) {
    return fail('排班不存在', 404, 'SCHEDULE_NOT_FOUND')
  }

  const slots = await db
    .select({
      dayIndex: schema.scheduleSlots.dayIndex,
      periodIndex: schema.scheduleSlots.periodIndex,
      displayName: schema.users.displayName,
      username: schema.users.username,
    })
    .from(schema.scheduleSlots)
    .leftJoin(schema.users, eq(schema.scheduleSlots.userId, schema.users.id))
    .where(eq(schema.scheduleSlots.scheduleId, scheduleId))
    .orderBy(schema.scheduleSlots.dayIndex, schema.scheduleSlots.periodIndex)

  const daysConfig = JSON.parse(schedule.daysConfig) as { index: number; label: string }[]
  const periodsConfig = JSON.parse(schedule.periodsConfig) as { index: number; label: string; startTime: string; endTime: string }[]

  const days = daysConfig.sort((a, b) => a.index - b.index)
  const periods = periodsConfig.sort((a, b) => a.index - b.index)

  const slotMap = new Map<string, typeof slots[number]>()
  for (const slot of slots) {
    slotMap.set(`${slot.dayIndex}:${slot.periodIndex}`, slot)
  }

  // Build CSV with BOM for Excel compatibility
  const rows: string[] = []
  const header = ['时段 \\ 日期', ...days.map((d) => d.label)]
  rows.push(header.join(','))

  for (const period of periods) {
    const row = [`${period.label} (${period.startTime}-${period.endTime})`]
    for (const day of days) {
      const slot = slotMap.get(`${day.index}:${period.index}`)
      row.push(slot?.displayName ?? '未分配')
    }
    rows.push(row.join(','))
  }

  const csv = '\uFEFF' + rows.join('\n')

  const filename = `${schedule.templateName}-${schedule.weekYear}.csv`

  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${encodeURIComponent(filename)}"`,
    },
  })
}
