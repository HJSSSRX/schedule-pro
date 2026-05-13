'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ArrowLeftRight, Check, Clock, Loader2, LogOut, RefreshCw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'

type CurrentUser = {
  id: number
  username: string
  displayName: string
  role: 'super_admin' | 'admin' | 'member'
}

type DayConfig = { index: number; label: string }
type PeriodConfig = { index: number; label: string; startTime: string; endTime: string }

type Template = {
  id: number
  name: string
  daysConfig: DayConfig[]
  periodsConfig: PeriodConfig[]
}

type Slot = {
  id: number
  dayIndex: number
  periodIndex: number
  userId: number | null
  displayName: string | null
}

type Swap = {
  id: number
  fromSlotId: number
  requesterId: number
  toSlotId: number | null
  accepterId: number | null
  status: 'pending' | 'accepted' | 'approved' | 'rejected' | 'cancelled'
  reason: string | null
  createdAt: string
  requesterName: string
  accepterName: string | null
  fromDayIndex: number
  fromPeriodIndex: number
  toDayIndex: number | null
  toPeriodIndex: number | null
}

const statusLabels: Record<string, string> = {
  pending: '待处理',
  accepted: '已接受',
  approved: '已批准',
  rejected: '已拒绝',
  cancelled: '已取消',
}

const statusStyles: Record<string, string> = {
  pending: 'bg-amber-500/10 text-amber-700 border-amber-500/30',
  accepted: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/30',
  approved: 'bg-blue-500/10 text-blue-700 border-blue-500/30',
  rejected: 'bg-destructive/10 text-destructive border-destructive/30',
  cancelled: 'bg-muted text-muted-foreground border-muted',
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

function describeSlot(dayIndex: number, periodIndex: number, template: Template | null) {
  const day = template?.daysConfig.find((d) => d.index === dayIndex)
  const period = template?.periodsConfig.find((p) => p.index === periodIndex)
  return `${day?.label ?? `第${dayIndex + 1}天`} · ${period?.label ?? `时段${periodIndex + 1}`}`
}

export default function SwapPage() {
  const router = useRouter()
  const [user, setUser] = useState<CurrentUser | null>(null)
  const [templates, setTemplates] = useState<Template[]>([])
  const [selectedTemplateId, setSelectedTemplateId] = useState('')
  const [weekYear, setWeekYear] = useState(getDefaultWeekYear)
  const [mySlots, setMySlots] = useState<Slot[]>([])
  const [otherSlots, setOtherSlots] = useState<Slot[]>([])
  const [swaps, setSwaps] = useState<Swap[]>([])
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [selectedFromSlotId, setSelectedFromSlotId] = useState('')
  const [selectedToSlotId, setSelectedToSlotId] = useState('')
  const [reason, setReason] = useState('')
  const [actioningSwapId, setActioningSwapId] = useState<number | null>(null)

  const selectedTemplate = templates.find((t) => String(t.id) === selectedTemplateId) ?? null

  useEffect(() => {
    async function load() {
      const [meRes, templatesRes] = await Promise.all([
        fetch('/api/auth/me'),
        fetch('/api/templates'),
      ])
      const me = await meRes.json()
      const tpl = await templatesRes.json()

      if (!me.ok || !tpl.ok) {
        router.replace('/login')
        return
      }

      setUser(me.data.user)
      const loaded = tpl.data.templates as Template[]
      setTemplates(loaded)
      if (loaded.length > 0) setSelectedTemplateId(String(loaded[0].id))
      setLoading(false)
    }
    load()
  }, [router])

  useEffect(() => {
    if (!selectedTemplate || !user) return
    loadSlotsAndSwaps()
  }, [selectedTemplate, user, weekYear])

  async function loadSlotsAndSwaps() {
    if (!selectedTemplate) return
    setError('')

    const [schedRes, swapRes] = await Promise.all([
      fetch(`/api/schedule?templateId=${selectedTemplate.id}&weekYear=${weekYear}`),
      fetch(`/api/swap?status=pending`),
    ])
    const sched = await schedRes.json()
    const swp = await swapRes.json()

    if (sched.ok && sched.data.schedule) {
      const all: Slot[] = sched.data.slots
      setMySlots(all.filter((s) => s.userId === user?.id))
      setOtherSlots(all.filter((s) => s.userId && s.userId !== user?.id))
    } else {
      setMySlots([])
      setOtherSlots([])
    }

    if (swp.ok) {
      setSwaps(swp.data.swaps)
    }
  }

  async function submitSwap() {
    if (!selectedFromSlotId) return
    setSubmitting(true)
    setError('')
    setMessage('')

    const body: Record<string, unknown> = {
      fromSlotId: Number(selectedFromSlotId),
      reason: reason || null,
    }
    if (selectedToSlotId) {
      body.toSlotId = Number(selectedToSlotId)
    }

    const res = await fetch('/api/swap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const result = await res.json()

    if (!res.ok || !result.ok) {
      setError(result.error ?? '发起换班失败')
    } else {
      setMessage('换班请求已发起')
      setSelectedFromSlotId('')
      setSelectedToSlotId('')
      setReason('')
      loadSlotsAndSwaps()
    }
    setSubmitting(false)
  }

  async function handleSwapAction(swapId: number, action: 'accept' | 'approve' | 'reject' | 'cancel') {
    setActioningSwapId(swapId)
    setError('')
    setMessage('')

    if (action === 'cancel') {
      const res = await fetch(`/api/swap/${swapId}`, { method: 'DELETE' })
      const result = await res.json()
      if (!res.ok || !result.ok) {
        setError(result.error ?? '取消失败')
      } else {
        setMessage('已取消换班请求')
        loadSlotsAndSwaps()
      }
    } else {
      const res = await fetch(`/api/swap/${swapId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      const result = await res.json()
      if (!res.ok || !result.ok) {
        setError(result.error ?? '操作失败')
      } else {
        setMessage(action === 'reject' ? '已拒绝换班请求' : '换班已完成')
        loadSlotsAndSwaps()
      }
    }
    setActioningSwapId(null)
  }

  const pendingSwaps = swaps.filter((s) => s.status === 'pending')
  const resolvedSwaps = swaps.filter((s) => s.status !== 'pending')
  const swapsToMe = pendingSwaps.filter((s) => s.accepterId === user?.id)
  const swapsFromMe = pendingSwaps.filter((s) => s.requesterId === user?.id)

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-muted/40">
        <p className="text-sm text-muted-foreground">正在加载...</p>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-muted/40">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <ArrowLeftRight className="h-6 w-6" />
            <div>
              <h1 className="font-semibold">换班管理</h1>
              <p className="text-sm text-muted-foreground">发起和查看换班请求</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" asChild>
              <Link href="/dashboard">返回工作台</Link>
            </Button>
            <Button size="sm" variant="outline" onClick={loadSlotsAndSwaps}>
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl space-y-6 px-4 py-8">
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

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>发起换班</CardTitle>
              <CardDescription>选择你想换出的时段，以及你想换入的时段</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="swapTemplate">排班模板</Label>
                  <select
                    id="swapTemplate"
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
                    value={selectedTemplateId}
                    onChange={(e) => setSelectedTemplateId(e.target.value)}
                  >
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="swapWeek">周次</Label>
                  <input
                    id="swapWeek"
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
                    value={weekYear}
                    onChange={(e) => setWeekYear(e.target.value)}
                    placeholder="2026-W20"
                  />
                </div>
              </div>

              {mySlots.length === 0 ? (
                <p className="text-sm text-muted-foreground">当前周次没有你的排班。等待管理员确认排班后即可发起换班。</p>
              ) : (
                <>
                  <div className="space-y-2">
                    <Label>我要换出的时段</Label>
                    <select
                      className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
                      value={selectedFromSlotId}
                      onChange={(e) => setSelectedFromSlotId(e.target.value)}
                    >
                      <option value="">请选择...</option>
                      {mySlots.map((slot) => (
                        <option key={slot.id} value={slot.id}>
                          {describeSlot(slot.dayIndex, slot.periodIndex, selectedTemplate)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <Label>想换入的时段（可选）</Label>
                    <select
                      className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
                      value={selectedToSlotId}
                      onChange={(e) => setSelectedToSlotId(e.target.value)}
                    >
                      <option value="">不限（寻找任何人）</option>
                      {otherSlots.map((slot) => (
                        <option key={slot.id} value={slot.id}>
                          {slot.displayName} — {describeSlot(slot.dayIndex, slot.periodIndex, selectedTemplate)}
                        </option>
                      ))}
                    </select>
                    {otherSlots.length === 0 ? (
                      <p className="text-xs text-muted-foreground">当前周次没有其他成员的排班</p>
                    ) : null}
                  </div>

                  <div className="space-y-2">
                    <Label>换班原因</Label>
                    <textarea
                      className="flex min-h-[60px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="可选填写"
                    />
                  </div>

                  <Button onClick={submitSwap} disabled={!selectedFromSlotId || submitting} className="w-full">
                    {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                    发起换班
                  </Button>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>待处理的换班请求</CardTitle>
              <CardDescription>
                {pendingSwaps.length === 0 ? '目前没有待处理的换班请求' : `共 ${pendingSwaps.length} 条待处理`}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {swapsToMe.length > 0 ? (
                <div>
                  <h4 className="mb-2 text-sm font-medium">等待你处理的</h4>
                  <div className="space-y-3">
                    {swapsToMe.map((swap) => (
                      <SwapCard
                        key={swap.id}
                        swap={swap}
                        template={selectedTemplate}
                        currentUserId={user?.id ?? 0}
                        currentUserRole={user?.role ?? 'member'}
                        actioning={actioningSwapId === swap.id}
                        onAction={(a) => handleSwapAction(swap.id, a)}
                      />
                    ))}
                  </div>
                </div>
              ) : null}

              {swapsFromMe.length > 0 ? (
                <div>
                  <h4 className="mb-2 text-sm font-medium">我发起的</h4>
                  <div className="space-y-3">
                    {swapsFromMe.map((swap) => (
                      <SwapCard
                        key={swap.id}
                        swap={swap}
                        template={selectedTemplate}
                        currentUserId={user?.id ?? 0}
                        currentUserRole={user?.role ?? 'member'}
                        actioning={actioningSwapId === swap.id}
                        onAction={(a) => handleSwapAction(swap.id, a)}
                      />
                    ))}
                  </div>
                </div>
              ) : null}

              {pendingSwaps.length === 0 ? (
                <p className="text-sm text-muted-foreground">暂无待处理的请求</p>
              ) : null}
            </CardContent>
          </Card>
        </div>

        {resolvedSwaps.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>已处理的换班记录</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {resolvedSwaps.slice(0, 20).map((swap) => (
                  <div key={swap.id} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                    <div className="flex items-center gap-2">
                      <span>{swap.requesterName}</span>
                      <ArrowLeftRight className="h-3 w-3 text-muted-foreground" />
                      <span>{swap.accepterName ?? '—'}</span>
                      <span className="text-xs text-muted-foreground">
                        {describeSlot(swap.fromDayIndex, swap.fromPeriodIndex, selectedTemplate)}
                        {' → '}
                        {swap.toDayIndex != null && swap.toPeriodIndex != null ? describeSlot(swap.toDayIndex, swap.toPeriodIndex, selectedTemplate) : '—'}
                      </span>
                    </div>
                    <span className={`rounded-full border px-2 py-0.5 text-xs ${statusStyles[swap.status]}`}>
                      {statusLabels[swap.status]}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ) : null}
      </section>
    </main>
  )
}

function SwapCard({
  swap,
  template,
  currentUserId,
  currentUserRole,
  actioning,
  onAction,
}: {
  swap: Swap
  template: Template | null
  currentUserId: number
  currentUserRole: string
  actioning: boolean
  onAction: (action: 'accept' | 'approve' | 'reject' | 'cancel') => void
}) {
  const isRequester = swap.requesterId === currentUserId
  const isAccepter = swap.accepterId === currentUserId
  const isAdmin = currentUserRole !== 'member'

  return (
    <div className="rounded-lg border bg-background p-3 text-sm space-y-2">
      <div className="flex items-start justify-between">
        <div>
          <p>
            <span className="font-medium">{swap.requesterName}</span>
            {' 的 '}
            {describeSlot(swap.fromDayIndex, swap.fromPeriodIndex, template)}
          </p>
          <p className="text-xs text-muted-foreground">
            {'↔ 换入 '}
            {swap.toSlotId != null
              ? `${swap.accepterName ?? '—'} 的 ${describeSlot(swap.toDayIndex!, swap.toPeriodIndex!, template)}`
              : '任意时段'}
          </p>
          {swap.reason ? (
            <p className="text-xs text-muted-foreground">原因：{swap.reason}</p>
          ) : null}
        </div>
        <span className={`rounded-full border px-2 py-0.5 text-xs shrink-0 ${statusStyles[swap.status]}`}>
          {statusLabels[swap.status]}
        </span>
      </div>

      {swap.status === 'pending' ? (
        <div className="flex gap-2 pt-1">
          {isAccepter ? (
            <>
              <Button size="sm" onClick={() => onAction('accept')} disabled={actioning}>
                <Check className="mr-1 h-3 w-3" /> 接受
              </Button>
              <Button size="sm" variant="outline" onClick={() => onAction('reject')} disabled={actioning}>
                <X className="mr-1 h-3 w-3" /> 拒绝
              </Button>
            </>
          ) : null}
          {isAdmin && !isRequester ? (
            <>
              <Button size="sm" onClick={() => onAction('approve')} disabled={actioning}>
                <Check className="mr-1 h-3 w-3" /> 批准
              </Button>
              <Button size="sm" variant="outline" onClick={() => onAction('reject')} disabled={actioning}>
                <X className="mr-1 h-3 w-3" /> 拒绝
              </Button>
            </>
          ) : null}
          {isRequester ? (
            <Button size="sm" variant="outline" onClick={() => onAction('cancel')} disabled={actioning}>
              <X className="mr-1 h-3 w-3" /> 取消
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
