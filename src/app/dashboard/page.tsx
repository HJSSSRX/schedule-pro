'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { CalendarCheck, LogOut, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

type CurrentUser = {
  id: number
  username: string
  displayName: string
  role: 'super_admin' | 'admin' | 'member'
  createdAt: string
}

export default function DashboardPage() {
  const router = useRouter()
  const [user, setUser] = useState<CurrentUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadMe() {
      const response = await fetch('/api/auth/me')
      const result = await response.json()

      if (!response.ok || !result.ok) {
        router.replace('/login')
        return
      }

      setUser(result.data.user)
      setLoading(false)
    }

    loadMe()
  }, [router])

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    router.replace('/login')
    router.refresh()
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
          <Button variant="outline" onClick={logout}>
            <LogOut className="mr-2 h-4 w-4" />
            退出登录
          </Button>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl gap-4 px-4 py-8 md:grid-cols-3">
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>欢迎，{user?.displayName}</CardTitle>
            <CardDescription>登录流程已跑通，下一步会接入成员首页和空闲填报。</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="rounded-lg border bg-background p-4 text-sm">
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <span className="text-muted-foreground">用户名：</span>
                  <span className="font-medium">{user?.username}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">角色：</span>
                  <span className="font-medium">{user?.role}</span>
                </div>
              </div>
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
              <li>✅ 项目骨架</li>
              <li>✅ 数据库 Schema</li>
              <li>✅ 认证 API</li>
              <li>✅ 登录页 UI</li>
              <li>⏳ 成员管理</li>
            </ul>
          </CardContent>
        </Card>
      </section>
    </main>
  )
}
