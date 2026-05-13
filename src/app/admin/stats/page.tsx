'use client'

import { useEffect, useMemo, useState } from 'react'
import { BarChart3, RefreshCcw } from 'lucide-react'
import { useRouter } from 'next/navigation'
import Shell from '@/components/layout/shell'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

type DutyStat = {
  userId: number
  username: string
  displayName: string
  totalCount: number
  lastUpdated: string | null
}

type ShellUser = { id: number; username: string; displayName: string; role: 'super_admin' | 'admin' | 'member' }

export default function AdminStatsPage() {
  const router = useRouter()
  const [user, setUser] = useState<ShellUser | null>(null)
  const [stats, setStats] = useState<DutyStat[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const maxCount = useMemo(() => Math.max(1, ...stats.map((stat) => stat.totalCount)), [stats])

  async function loadStats() {
    setLoading(true)
    setError('')

    const response = await fetch('/api/stats')
    const result = await response.json()

    if (!response.ok || !result.ok) {
      setError(result.error ?? '加载统计失败')
      setLoading(false)
      return
    }

    setStats(result.data.stats)
    setLoading(false)
  }

  useEffect(() => {
    async function init() {
      const meRes = await fetch('/api/auth/me')
      const me = await meRes.json()
      if (!me.ok) { router.replace('/login'); return }
      setUser(me.data.user)
      loadStats()
    }
    init()
  }, [router])

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/40">
        <p className="text-sm text-muted-foreground">正在加载...</p>
      </div>
    )
  }

  return (
    <Shell user={user}>
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-semibold">值班统计</h2>
            <p className="text-sm text-muted-foreground">查看团队成员累计值班次数，用于后续均衡排班。</p>
          </div>
          <Button variant="outline" onClick={loadStats} disabled={loading}>
            <RefreshCcw className="mr-2 h-4 w-4" />
            刷新
          </Button>
        </div>

        {error ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle>累计值班次数</CardTitle>
            <CardDescription>确认排班后会自动累计，打卡记录独立保存。</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-muted-foreground">正在加载...</p>
            ) : stats.length === 0 ? (
              <p className="text-sm text-muted-foreground">暂无成员统计。</p>
            ) : (
              <div className="space-y-4">
                {stats.map((stat) => (
                  <div className="space-y-2" key={stat.userId}>
                    <div className="flex items-center justify-between text-sm">
                      <div>
                        <span className="font-medium">{stat.displayName}</span>
                        <span className="ml-2 text-muted-foreground">@{stat.username}</span>
                      </div>
                      <span className="font-semibold">{stat.totalCount}</span>
                    </div>
                    <div className="h-3 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.max(4, Math.round((stat.totalCount / maxCount) * 100))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </Shell>
  )
}
