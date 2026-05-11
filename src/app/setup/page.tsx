'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FormEvent, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export default function SetupPage() {
  const router = useRouter()
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('管理员')
  const [teamName, setTeamName] = useState('我的团队')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setLoading(true)

    try {
      const response = await fetch('/api/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, displayName, teamName }),
      })
      const result = await response.json()

      if (!response.ok || !result.ok) {
        setError(result.error ?? '初始化失败')
        return
      }

      router.replace('/dashboard')
      router.refresh()
    } catch {
      setError('网络异常，请稍后重试')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 px-4 py-10">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <CardTitle className="text-2xl">初始化 SmartRoster</CardTitle>
            <CardDescription className="mt-2">创建第一个管理员账号和默认团队</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={onSubmit}>
            <div className="space-y-2">
              <Label htmlFor="teamName">团队名称</Label>
              <Input id="teamName" value={teamName} onChange={(event) => setTeamName(event.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="displayName">管理员昵称</Label>
              <Input id="displayName" value={displayName} onChange={(event) => setDisplayName(event.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="username">管理员用户名</Label>
              <Input id="username" value={username} onChange={(event) => setUsername(event.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">管理员密码</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="至少 8 位"
                required
              />
            </div>
            {error ? (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </div>
            ) : null}
            <Button className="w-full" type="submit" disabled={loading}>
              {loading ? '初始化中...' : '完成初始化'}
            </Button>
          </form>
          <p className="mt-6 text-center text-sm text-muted-foreground">
            已经初始化？{' '}
            <Link className="font-medium text-foreground underline-offset-4 hover:underline" href="/login">
              返回登录
            </Link>
          </p>
        </CardContent>
      </Card>
    </main>
  )
}
