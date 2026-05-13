'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import { CalendarDays, Plus, RefreshCcw, Trash2 } from 'lucide-react'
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
  constraints: Record<string, unknown>
  algorithm: string
  isActive: boolean
}

const DEFAULT_DAYS: DayConfig[] = [
  { index: 0, label: '周一' },
  { index: 1, label: '周二' },
  { index: 2, label: '周三' },
  { index: 3, label: '周四' },
  { index: 4, label: '周五' },
]

const DEFAULT_PERIODS: PeriodConfig[] = [
  { index: 0, label: '第一节大课', startTime: '08:00', endTime: '09:40' },
  { index: 1, label: '第二节大课', startTime: '10:00', endTime: '11:40' },
  { index: 2, label: '中午', startTime: '12:00', endTime: '14:00' },
  { index: 3, label: '第三节大课', startTime: '14:00', endTime: '15:40' },
  { index: 4, label: '第四节大课', startTime: '16:00', endTime: '17:40' },
  { index: 5, label: '晚休息', startTime: '17:40', endTime: '19:00' },
  { index: 6, label: '晚自习', startTime: '19:00', endTime: '21:00' },
]

type ShellUser = { id: number; username: string; displayName: string; role: 'super_admin' | 'admin' | 'member' }

export default function AdminTemplatesPage() {
  const router = useRouter()
  const [user, setUser] = useState<ShellUser | null>(null)
  const [templates, setTemplates] = useState<ScheduleTemplate[]>([])
  const [name, setName] = useState('日常值班')
  const [algorithm, setAlgorithm] = useState('balanced')
  const [daysText, setDaysText] = useState(DEFAULT_DAYS.map((day) => day.label).join('\n'))
  const [periodsText, setPeriodsText] = useState(DEFAULT_PERIODS.map((period) => `${period.label},${period.startTime},${period.endTime}`).join('\n'))
  const [maxPerDay, setMaxPerDay] = useState('2')
  const [maxPerWeek, setMaxPerWeek] = useState('10')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  const templateCount = useMemo(() => templates.length, [templates])

  async function loadTemplates() {
    setLoading(true)
    setError('')

    try {
      const response = await fetch('/api/templates')
      const result = await response.json()

      if (!response.ok || !result.ok) {
        setError(result.error ?? '加载模板失败')
        return
      }

      setTemplates(result.data.templates)
    } catch {
      setError('网络异常，请稍后重试')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    async function init() {
      const meRes = await fetch('/api/auth/me')
      const me = await meRes.json()
      if (!me.ok) { router.replace('/login'); return }
      setUser(me.data.user)
      loadTemplates()
    }
    init()
  }, [router])

  function parseDays() {
    return daysText
      .split('\n')
      .map((label) => label.trim())
      .filter(Boolean)
      .map((label, index) => ({ index, label }))
  }

  function parsePeriods() {
    return periodsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, index) => {
        const [label, startTime, endTime] = line.split(',').map((item) => item.trim())

        return {
          index,
          label: label || `时段 ${index + 1}`,
          startTime: startTime || '00:00',
          endTime: endTime || '00:00',
        }
      })
  }

  async function createTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setError('')

    const daysConfig = parseDays()
    const periodsConfig = parsePeriods()

    if (daysConfig.length === 0 || periodsConfig.length === 0) {
      setError('请至少配置 1 天和 1 个时段')
      setSubmitting(false)
      return
    }

    try {
      const response = await fetch('/api/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          algorithm,
          daysConfig,
          periodsConfig,
          constraints: {
            maxPerDay: Number(maxPerDay) || 1,
            maxPerWeek: Number(maxPerWeek) || 10,
          },
        }),
      })
      const result = await response.json()

      if (!response.ok || !result.ok) {
        setError(result.error ?? '创建模板失败')
        return
      }

      await loadTemplates()
    } catch {
      setError('网络异常，请稍后重试')
    } finally {
      setSubmitting(false)
    }
  }

  async function deleteTemplate(template: ScheduleTemplate) {
    if (!window.confirm(`确定删除模板「${template.name}」吗？`)) {
      return
    }

    const response = await fetch(`/api/templates/${template.id}`, { method: 'DELETE' })
    const result = await response.json()

    if (!response.ok || !result.ok) {
      setError(result.error ?? '删除模板失败')
      return
    }

    await loadTemplates()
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
            <h2 className="text-lg font-semibold">排班模板</h2>
            <p className="text-sm text-muted-foreground">配置每周排班的天数、时段和基础约束。</p>
          </div>
          <Button variant="outline" onClick={loadTemplates} disabled={loading}>
            <RefreshCcw className="mr-2 h-4 w-4" />
            刷新
          </Button>
        </div>

        {error ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-[420px_1fr]">
          <Card>
            <CardHeader>
              <CardTitle>创建模板</CardTitle>
              <CardDescription>每行一个日期；时段用“名称,开始时间,结束时间”。</CardDescription>
            </CardHeader>
            <CardContent>
              <form className="space-y-4" onSubmit={createTemplate}>
                <div className="space-y-2">
                  <Label htmlFor="name">模板名称</Label>
                  <Input id="name" value={name} onChange={(event) => setName(event.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="algorithm">排班策略</Label>
                  <select
                    id="algorithm"
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    value={algorithm}
                    onChange={(event) => setAlgorithm(event.target.value)}
                  >
                    <option value="balanced">均匀分配</option>
                    <option value="round_robin">轮转制</option>
                    <option value="preference">偏好优先</option>
                    <option value="manual">手动模式</option>
                  </select>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="maxPerDay">每天最多班次</Label>
                    <Input id="maxPerDay" type="number" min="1" value={maxPerDay} onChange={(event) => setMaxPerDay(event.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="maxPerWeek">每周最多班次</Label>
                    <Input id="maxPerWeek" type="number" min="1" value={maxPerWeek} onChange={(event) => setMaxPerWeek(event.target.value)} />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="days">日期配置</Label>
                  <textarea
                    id="days"
                    className="min-h-28 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    value={daysText}
                    onChange={(event) => setDaysText(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="periods">时段配置</Label>
                  <textarea
                    id="periods"
                    className="min-h-40 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    value={periodsText}
                    onChange={(event) => setPeriodsText(event.target.value)}
                  />
                </div>
                <Button className="w-full" type="submit" disabled={submitting}>
                  <Plus className="mr-2 h-4 w-4" />
                  {submitting ? '创建中...' : '创建模板'}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>模板列表</CardTitle>
              <CardDescription>当前团队共有 {templateCount} 个模板。</CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <p className="text-sm text-muted-foreground">正在加载模板...</p>
              ) : templates.length === 0 ? (
                <p className="text-sm text-muted-foreground">暂无模板。</p>
              ) : (
                <div className="space-y-3">
                  {templates.map((template) => (
                    <div className="rounded-lg border bg-background p-4" key={template.id}>
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <h3 className="font-semibold">{template.name}</h3>
                          <p className="mt-1 text-sm text-muted-foreground">
                            {template.daysConfig.length} 天 × {template.periodsConfig.length} 个时段 · {template.algorithm}
                          </p>
                        </div>
                        <Button variant="ghost" size="sm" onClick={() => deleteTemplate(template)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2 text-xs text-muted-foreground">
                        {template.daysConfig.map((day) => (
                          <span className="rounded-full bg-muted px-2 py-1" key={day.index}>{day.label}</span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </Shell>
  )
}
