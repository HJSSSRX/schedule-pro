'use client'

import { FormEvent, useEffect, useState } from 'react'
import { Plus, RefreshCcw, Trash2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import Shell from '@/components/layout/shell'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

type Member = {
  id: number
  username: string
  displayName: string
  role: string
  teamRole: string
  joinedAt?: string
}

type ShellUser = { id: number; username: string; displayName: string; role: 'super_admin' | 'admin' | 'member' }

export default function AdminUsersPage() {
  const router = useRouter()
  const [user, setUser] = useState<ShellUser | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<'member' | 'admin'>('member')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  async function loadMembers() {
    setLoading(true)
    setError('')

    try {
      const response = await fetch('/api/users')
      const result = await response.json()

      if (!response.ok || !result.ok) {
        setError(result.error ?? '加载成员失败')
        return
      }

      setMembers(result.data.members)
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
      loadMembers()
    }
    init()
  }, [router])

  async function createMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setError('')

    try {
      const response = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, displayName, password, role }),
      })
      const result = await response.json()

      if (!response.ok || !result.ok) {
        setError(result.error ?? '创建成员失败')
        return
      }

      setUsername('')
      setDisplayName('')
      setPassword('')
      setRole('member')
      await loadMembers()
    } catch {
      setError('网络异常，请稍后重试')
    } finally {
      setSubmitting(false)
    }
  }

  async function deleteMember(member: Member) {
    if (!window.confirm(`确定删除成员「${member.displayName}」吗？`)) {
      return
    }

    const response = await fetch(`/api/users/${member.id}`, { method: 'DELETE' })
    const result = await response.json()

    if (!response.ok || !result.ok) {
      setError(result.error ?? '删除成员失败')
      return
    }

    await loadMembers()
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
            <h2 className="text-lg font-semibold">成员管理</h2>
            <p className="text-sm text-muted-foreground">添加、查看和删除团队成员。</p>
          </div>
          <Button variant="outline" onClick={loadMembers} disabled={loading}>
            <RefreshCcw className="mr-2 h-4 w-4" />
            刷新
          </Button>
        </div>

        {error ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
          <Card>
            <CardHeader>
              <CardTitle>添加成员</CardTitle>
              <CardDescription>成员创建后即可使用用户名和密码登录。</CardDescription>
            </CardHeader>
            <CardContent>
              <form className="space-y-4" onSubmit={createMember}>
                <div className="space-y-2">
                  <Label htmlFor="username">用户名</Label>
                  <Input id="username" value={username} onChange={(event) => setUsername(event.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="displayName">昵称</Label>
                  <Input id="displayName" value={displayName} onChange={(event) => setDisplayName(event.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">初始密码</Label>
                  <Input id="password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="role">角色</Label>
                  <select
                    id="role"
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    value={role}
                    onChange={(event) => setRole(event.target.value as 'member' | 'admin')}
                  >
                    <option value="member">成员</option>
                    <option value="admin">管理员</option>
                  </select>
                </div>
                <Button className="w-full" type="submit" disabled={submitting}>
                  <Plus className="mr-2 h-4 w-4" />
                  {submitting ? '添加中...' : '添加成员'}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>成员列表</CardTitle>
              <CardDescription>当前团队共有 {members.length} 名成员。</CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <p className="text-sm text-muted-foreground">正在加载成员...</p>
              ) : members.length === 0 ? (
                <p className="text-sm text-muted-foreground">暂无成员。</p>
              ) : (
                <div className="overflow-hidden rounded-lg border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/60 text-left">
                      <tr>
                        <th className="px-4 py-3 font-medium">昵称</th>
                        <th className="px-4 py-3 font-medium">用户名</th>
                        <th className="px-4 py-3 font-medium">角色</th>
                        <th className="px-4 py-3 text-right font-medium">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {members.map((member) => (
                        <tr className="border-t" key={member.id}>
                          <td className="px-4 py-3 font-medium">{member.displayName}</td>
                          <td className="px-4 py-3 text-muted-foreground">{member.username}</td>
                          <td className="px-4 py-3 text-muted-foreground">{member.teamRole}</td>
                          <td className="px-4 py-3 text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => deleteMember(member)}
                              disabled={member.role === 'super_admin'}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </Shell>
  )
}
