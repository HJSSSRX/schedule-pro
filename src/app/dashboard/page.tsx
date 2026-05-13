'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ArrowLeftRight, CalendarCheck, CheckCircle2, LogOut, Save, Settings, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

type CurrentUser = {
  id: number
  username: string
  displayName: string
  role: 'super_admin' | 'admin' | 'member'
  createdAt: string
}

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

type CheckinSlot = {
  id: number
  dayIndex: number
  periodIndex: number
  userId: number | null
  displayName: string | null
  checkedAt: string | null
}

type Preference = 1 | 2 | 3

const preferenceStyles: Record<Preference, string> = {
  1: 'border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/15',
  2: 'border-amber-500/40 bg-amber-500/10 text-amber-700 hover:bg-amber-500/15',
  3: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15',
}

const preferenceLabels: Record<Preference, string> = {
  1: '不方便',
  2: '可值班',
  3: '很方便',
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

function buildDefaultPreferences(template: ScheduleTemplate | null) {
  const next: Record<string, Preference> = {}

  if (!template) {
    return next
  }

  for (const day of template.daysConfig) {
    for (const period of template.periodsConfig) {
      next[getSlotKey(day.index, period.index)] = 3
    }
  }

  return next
}

export default function DashboardPage() {
  const router = useRouter()
  const [user, setUser] = useState<CurrentUser | null>(null)
  const [templates, setTemplates] = useState<ScheduleTemplate[]>([])
  const [selectedTemplateId, setSelectedTemplateId] = useState('')
  const [weekYear, setWeekYear] = useState(getDefaultWeekYear)
  const [preferences, setPreferences] = useState<Record<string, Preference>>({})
  const [checkinSchedule, setCheckinSchedule] = useState<Schedule | null>(null)
  const [mySlots, setMySlots] = useState<CheckinSlot[]>([])
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [checkingSlotId, setCheckingSlotId] = useState<number | null>(null)

  const selectedTemplate = templates.find((template) => String(template.id) === selectedTemplateId) ?? null

  useEffect(() => {
    async function loadInitialData() {
      const [meResponse, templatesResponse] = await Promise.all([
        fetch('/api/auth/me'),
        fetch('/api/templates'),
      ])
      const meResult = await meResponse.json()
      const templatesResult = await templatesResponse.json()

      if (!meResponse.ok || !meResult.ok) {
        router.replace('/login')
        return
      }

      if (!templatesResponse.ok || !templatesResult.ok) {
        setError(templatesResult.error ?? '加载模板失败')
        setUser(meResult.data.user)
        setLoading(false)
        return
      }

      const loadedTemplates = templatesResult.data.templates as ScheduleTemplate[]

      setUser(meResult.data.user)
      setTemplates(loadedTemplates)

      if (loadedTemplates.length > 0) {
        setSelectedTemplateId(String(loadedTemplates[0].id))
      }

      setLoading(false)
    }

    loadInitialData()
  }, [router])

  useEffect(() => {
    async function loadAvailability() {
      if (!selectedTemplate) {
        setPreferences({})
        return
      }

      setError('')
      setMessage('')

      const defaults = buildDefaultPreferences(selectedTemplate)
      const response = await fetch(`/api/availability?templateId=${selectedTemplate.id}&weekYear=${weekYear}`)
      const result = await response.json()

      if (!response.ok || !result.ok) {
        setError(result.error ?? '加载空闲状态失败')
        setPreferences(defaults)
        return
      }

      const next = { ...defaults }

      for (const slot of result.data.slots) {
        next[getSlotKey(slot.dayIndex, slot.periodIndex)] = slot.preference
      }

      setPreferences(next)
    }

    loadAvailability()
  }, [selectedTemplate, weekYear])

  useEffect(() => {
    async function loadMySchedule() {
      if (!selectedTemplate || !user) {
        setCheckinSchedule(null)
        setMySlots([])
        return
      }

      const scheduleResponse = await fetch(`/api/schedule?templateId=${selectedTemplate.id}&weekYear=${weekYear}`)
      const scheduleResult = await scheduleResponse.json()

      if (!scheduleResponse.ok || !scheduleResult.ok || !scheduleResult.data.schedule) {
        setCheckinSchedule(null)
        setMySlots([])
        return
      }

      const checkinResponse = await fetch(`/api/checkin?scheduleId=${scheduleResult.data.schedule.id}`)
      const checkinResult = await checkinResponse.json()

      if (!checkinResponse.ok || !checkinResult.ok) {
        setCheckinSchedule(scheduleResult.data.schedule)
        setMySlots([])
        return
      }

      setCheckinSchedule(scheduleResult.data.schedule)
      setMySlots(checkinResult.data.slots.filter((slot: CheckinSlot) => slot.userId === user.id))
    }

    loadMySchedule()
  }, [selectedTemplate, user, weekYear])

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    router.replace('/login')
    router.refresh()
  }

  function cyclePreference(dayIndex: number, periodIndex: number) {
    const key = getSlotKey(dayIndex, periodIndex)
    const current = preferences[key] ?? 3
    const next = current === 3 ? 2 : current === 2 ? 1 : 3

    setPreferences((previous) => ({ ...previous, [key]: next }))
  }

  async function saveAvailability() {
    if (!selectedTemplate) {
      return
    }

    setSaving(true)
    setError('')
    setMessage('')

    const slots = selectedTemplate.daysConfig.flatMap((day) => (
      selectedTemplate.periodsConfig.map((period) => ({
        dayIndex: day.index,
        periodIndex: period.index,
        preference: preferences[getSlotKey(day.index, period.index)] ?? 3,
      }))
    ))

    try {
      const response = await fetch('/api/availability', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          templateId: selectedTemplate.id,
          weekYear,
          slots,
        }),
      })
      const result = await response.json()

      if (!response.ok || !result.ok) {
        setError(result.error ?? '保存失败')
        return
      }

      setMessage(`已保存 ${result.data.count} 个时段`)
    } catch {
      setError('网络异常，请稍后重试')
    } finally {
      setSaving(false)
    }
  }

  async function checkIn(slotId: number) {
    setCheckingSlotId(slotId)
    setError('')
    setMessage('')

    try {
      const response = await fetch('/api/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slotId }),
      })
      const result = await response.json()

      if (!response.ok || !result.ok) {
        setError(result.error ?? '打卡失败')
        return
      }

      setMySlots((previous) => previous.map((slot) => (
        slot.id === slotId ? { ...slot, checkedAt: result.data.checkin.checkedAt } : slot
      )))
      setMessage(result.data.alreadyChecked ? '该时段已经打过卡' : '打卡成功')
    } catch {
      setError('网络异常，请稍后重试')
    } finally {
      setCheckingSlotId(null)
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-muted/40 px-4">
        <p className="text-sm text-muted-foreground">正在加载工作台...</p>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-muted/40">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <CalendarCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-semibold">SmartRoster</h1>
              <p className="text-sm text-muted-foreground">智能排班协作平台</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {user?.role !== 'member' ? (
              <>
                <Button variant="outline" asChild>
                  <Link href="/admin/templates">
                    <Settings className="mr-2 h-4 w-4" />
                    模板
                  </Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link href="/admin/schedule">排班</Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link href="/admin/stats">统计</Link>
                </Button>
              </>
            ) : null}
            <Button variant="outline" asChild>
              <Link href="/dashboard/swap">
                <ArrowLeftRight className="mr-2 h-4 w-4" />
                换班
              </Link>
            </Button>
            <Button variant="outline" onClick={logout}>
              <LogOut className="mr-2 h-4 w-4" />
              退出登录
            </Button>
          </div>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl gap-4 px-4 py-8 md:grid-cols-3">
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>欢迎，{user?.displayName}</CardTitle>
            <CardDescription>填写本周空闲状态，排班时会优先参考你的偏好。</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="grid gap-3 rounded-lg border bg-background p-4 text-sm sm:grid-cols-3">
                <div>
                  <span className="text-muted-foreground">用户名：</span>
                  <span className="font-medium">{user?.username}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">角色：</span>
                  <span className="font-medium">{user?.role}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">周次：</span>
                  <span className="font-medium">{weekYear}</span>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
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
                  <Label htmlFor="weekYear">填报周次</Label>
                  <Input
                    id="weekYear"
                    value={weekYear}
                    onChange={(event) => setWeekYear(event.target.value)}
                    placeholder="2026-W19"
                  />
                </div>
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

              {!selectedTemplate ? (
                <div className="rounded-lg border bg-background p-6 text-center text-sm text-muted-foreground">
                  还没有排班模板，请管理员先创建模板。
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border bg-background">
                  <table className="w-full min-w-[720px] text-sm">
                    <thead className="bg-muted/60">
                      <tr>
                        <th className="w-32 px-3 py-3 text-left font-medium">时段</th>
                        {selectedTemplate.daysConfig.map((day) => (
                          <th className="px-3 py-3 text-center font-medium" key={day.index}>
                            {day.label}
                          </th>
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
                            const preference = preferences[getSlotKey(day.index, period.index)] ?? 3

                            return (
                              <td className="px-2 py-2" key={day.index}>
                                <button
                                  className={`w-full rounded-md border px-3 py-2 text-xs font-medium transition-colors ${preferenceStyles[preference]}`}
                                  type="button"
                                  onClick={() => cyclePreference(day.index, period.index)}
                                >
                                  {preferenceLabels[preference]}
                                </button>
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <Button onClick={saveAvailability} disabled={!selectedTemplate || saving}>
                <Save className="mr-2 h-4 w-4" />
                {saving ? '保存中...' : '保存空闲状态'}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              <CardTitle>开发进度</CardTitle>
            </div>
            <CardDescription>当前处于 MVP 基础链路阶段。</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>✅ 认证与登录</li>
              <li>✅ 成员管理</li>
              <li>✅ 模板管理</li>
              <li>✅ 空闲填报</li>
              <li>✅ 排班生成</li>
              <li>✅ 打卡统计</li>
              <li>✅ 换班功能</li>
            </ul>
            <div className="mt-6 space-y-2 text-sm">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-emerald-500" />
                <span>很方便：优先安排</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-amber-500" />
                <span>可值班：可以安排</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-destructive" />
                <span>不方便：尽量避开</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="md:col-start-3">
          <CardHeader>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5" />
              <CardTitle>我的排班</CardTitle>
            </div>
            <CardDescription>
              {checkinSchedule ? `${weekYear} · ${checkinSchedule.status}` : '当前周次还没有确认排班。'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {mySlots.length === 0 ? (
              <p className="text-sm text-muted-foreground">本周暂无你的排班。</p>
            ) : (
              <div className="space-y-3">
                {mySlots.map((slot) => {
                  const day = selectedTemplate?.daysConfig.find((item) => item.index === slot.dayIndex)
                  const period = selectedTemplate?.periodsConfig.find((item) => item.index === slot.periodIndex)

                  return (
                    <div className="rounded-lg border bg-background p-3 text-sm" key={slot.id}>
                      <div className="font-medium">{day?.label ?? `第 ${slot.dayIndex + 1} 天`} · {period?.label ?? `时段 ${slot.periodIndex + 1}`}</div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {period ? `${period.startTime}-${period.endTime}` : '时间待配置'}
                      </div>
                      {slot.checkedAt ? (
                        <div className="mt-3 rounded-md bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700">
                          已打卡：{slot.checkedAt}
                        </div>
                      ) : (
                        <Button
                          className="mt-3 w-full"
                          size="sm"
                          onClick={() => checkIn(slot.id)}
                          disabled={checkingSlotId === slot.id || checkinSchedule?.status !== 'confirmed'}
                        >
                          {checkingSlotId === slot.id ? '打卡中...' : '打卡'}
                        </Button>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </main>
  )
}
