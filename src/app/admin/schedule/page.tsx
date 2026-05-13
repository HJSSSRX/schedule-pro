'use client'

import { useEffect, useMemo, useState } from 'react'
import { CalendarCog, CheckCircle2, Download, RefreshCcw, Wand2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import Shell from '@/components/layout/shell'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

type DayConfig = {
  index: number
  label: string
}

type PeriodConfig = {
  index: number
  label: string
  startTime: string
  endTime: string
}

type ScheduleTemplate = {
  id: number
  name: string
  daysConfig: DayConfig[]
  periodsConfig: PeriodConfig[]
}

type Schedule = {
  id: number
  status: 'draft' | 'published' | 'confirmed'
  weekYear: string
}

type ScheduleSlot = {
  id: number
  dayIndex: number
  periodIndex: number
  userId: number | null
  displayName: string | null
  username: string | null
}

function getDefaultWeekYear() {
  const date = new Date()
  const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const dayNumber = target.getUTCDay() || 7

  target.setUTCDate(target.getUTCDate() + 4 - dayNumber)

  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1))
  const week = Math.ceil((((target.getTime() - yearStart.getTime()) / 86400000) + 1) / 7)

  return `${target.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
}

function getSlotKey(dayIndex: number, periodIndex: number) {
  return `${dayIndex}:${periodIndex}`
}

type ShellUser = { id: number; username: string; displayName: string; role: 'super_admin' | 'admin' | 'member' }

export default function AdminSchedulePage() {
  const router = useRouter()
  const [user, setUser] = useState<ShellUser | null>(null)
  const [templates, setTemplates] = useState<ScheduleTemplate[]>([])
  const [selectedTemplateId, setSelectedTemplateId] = useState('')
  const [weekYear, setWeekYear] = useState(getDefaultWeekYear)
  const [schedule, setSchedule] = useState<Schedule | null>(null)
  const [slots, setSlots] = useState<ScheduleSlot[]>([])
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [confirming, setConfirming] = useState(false)

  const selectedTemplate = templates.find((template) => String(template.id) === selectedTemplateId) ?? null
  const slotMap = useMemo(() => new Map(slots.map((slot) => [getSlotKey(slot.dayIndex, slot.periodIndex), slot])), [slots])

  async function loadTemplates() {
    const response = await fetch('/api/templates')
    const result = await response.json()

    if (!response.ok || !result.ok) {
      setError(result.error ?? '加载模板失败')
      return
    }

    const loadedTemplates = result.data.templates as ScheduleTemplate[]

    setTemplates(loadedTemplates)

    if (!selectedTemplateId && loadedTemplates.length > 0) {
      setSelectedTemplateId(String(loadedTemplates[0].id))
    }
  }

  async function loadSchedule(templateId = selectedTemplateId) {
    if (!templateId) {
      return
    }

    setError('')
    setMessage('')

    const response = await fetch(`/api/schedule?templateId=${templateId}&weekYear=${weekYear}`)
    const result = await response.json()

    if (!response.ok || !result.ok) {
      setError(result.error ?? '加载排班失败')
      return
    }

    setSchedule(result.data.schedule)
    setSlots(result.data.slots)
  }

  useEffect(() => {
    async function loadInitialData() {
      setLoading(true)
      const meRes = await fetch('/api/auth/me')
      const me = await meRes.json()
      if (!me.ok) { router.replace('/login'); return }
      setUser(me.data.user)
      await loadTemplates()
      setLoading(false)
    }

    loadInitialData()
  }, [router])

  useEffect(() => {
    loadSchedule()
  }, [selectedTemplateId, weekYear])

  async function generateSchedule() {
    if (!selectedTemplate) {
      return
    }

    setGenerating(true)
    setError('')
    setMessage('')

    try {
      const response = await fetch('/api/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ templateId: selectedTemplate.id, weekYear }),
      })
      const result = await response.json()

      if (!response.ok || !result.ok) {
        setError(result.error ?? '生成排班失败')
        return
      }

      setSchedule(result.data.schedule)
      setSlots(result.data.slots)
      setMessage('排班已生成，可检查后确认')
    } catch {
      setError('网络异常，请稍后重试')
    } finally {
      setGenerating(false)
    }
  }

  async function confirmSchedule() {
    if (!schedule) {
      return
    }

    setConfirming(true)
    setError('')
    setMessage('')

    try {
      const response = await fetch('/api/schedule/confirm', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scheduleId: schedule.id }),
      })
      const result = await response.json()

      if (!response.ok || !result.ok) {
        setError(result.error ?? '确认排班失败')
        return
      }

      await loadSchedule()
      setMessage(result.data.alreadyConfirmed ? '该排班已经确认过' : '排班已确认，值班次数已累计')
    } catch {
      setError('网络异常，请稍后重试')
    } finally {
      setConfirming(false)
    }
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/40">
        <p className="text-sm text-muted-foreground">正在加载...</p>
      </div>
    )
  }

  return (
    <Shell user={user}>
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-semibold">排班生成</h2>
            <p className="text-sm text-muted-foreground">根据成员空闲状态和历史次数自动生成排班。</p>
          </div>
          <Button variant="outline" onClick={() => loadSchedule()} disabled={loading}>
            <RefreshCcw className="mr-2 h-4 w-4" />
            刷新
          </Button>
        </div>

        {error ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        ) : null}

        {message ? (
          <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700">
            {message}
          </div>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle>生成设置</CardTitle>
            <CardDescription>选择一个模板和目标周次，生成会覆盖同一周的草稿排班。</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-[1fr_180px_auto_auto] md:items-end">
              <div className="space-y-2">
                <Label htmlFor="templateId">排班模板</Label>
                <select
                  id="templateId"
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  value={selectedTemplateId}
                  onChange={(event) => setSelectedTemplateId(event.target.value)}
                >
                  {templates.map((template) => (
                    <option key={template.id} value={template.id}>{template.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="weekYear">目标周次</Label>
                <Input id="weekYear" value={weekYear} onChange={(event) => setWeekYear(event.target.value)} />
              </div>
              <Button onClick={generateSchedule} disabled={!selectedTemplate || generating}>
                <Wand2 className="mr-2 h-4 w-4" />
                {generating ? '生成中...' : '生成排班'}
              </Button>
              <Button variant="secondary" onClick={confirmSchedule} disabled={!schedule || schedule.status === 'confirmed' || confirming}>
                <CheckCircle2 className="mr-2 h-4 w-4" />
                {confirming ? '确认中...' : '确认排班'}
              </Button>
              {schedule ? (
                <Button variant="outline" asChild>
                  <a href={`/api/schedule/export?scheduleId=${schedule.id}`} download>
                    <Download className="mr-2 h-4 w-4" />
                    导出 CSV
                  </a>
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>排班预览</CardTitle>
            <CardDescription>
              {schedule ? `当前状态：${schedule.status}` : '还没有生成排班。'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-muted-foreground">正在加载...</p>
            ) : !selectedTemplate ? (
              <p className="text-sm text-muted-foreground">请先创建排班模板。</p>
            ) : slots.length === 0 ? (
              <p className="text-sm text-muted-foreground">暂无排班，点击“生成排班”开始。</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border bg-background">
                <table className="w-full min-w-[720px] text-sm">
                  <thead className="bg-muted/60">
                    <tr>
                      <th className="w-32 px-3 py-3 text-left font-medium">时段</th>
                      {selectedTemplate.daysConfig.map((day) => (
                        <th className="px-3 py-3 text-center font-medium" key={day.index}>{day.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {selectedTemplate.periodsConfig.map((period) => (
                      <tr className="border-t" key={period.index}>
                        <td className="px-3 py-3">
                          <div className="font-medium">{period.label}</div>
                          <div className="text-xs text-muted-foreground">{period.startTime}-{period.endTime}</div>
                        </td>
                        {selectedTemplate.daysConfig.map((day) => {
                          const slot = slotMap.get(getSlotKey(day.index, period.index))

                          return (
                            <td className="px-2 py-2 text-center" key={day.index}>
                              <div className="rounded-md border bg-muted/30 px-2 py-2">
                                {slot?.displayName ?? '未分配'}
                              </div>
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </Shell>
  )
}
