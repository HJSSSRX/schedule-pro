'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import {
  ArrowLeftRight,
  BarChart3,
  CalendarCheck,
  Check,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Settings,
  Users,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type ShellUser = {
  id: number
  username: string
  displayName: string
  role: 'super_admin' | 'admin' | 'member'
}

type TeamInfo = {
  id: number
  name: string
  role: string
}

type NavItem = {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  adminOnly?: boolean
}

const navItems: NavItem[] = [
  { href: '/dashboard', label: '工作台', icon: LayoutDashboard },
  { href: '/dashboard/swap', label: '换班', icon: ArrowLeftRight },
  { href: '/admin/users', label: '成员管理', icon: Users, adminOnly: true },
  { href: '/admin/templates', label: '模板管理', icon: Settings, adminOnly: true },
  { href: '/admin/schedule', label: '排班管理', icon: CalendarCheck, adminOnly: true },
  { href: '/admin/stats', label: '值班统计', icon: BarChart3, adminOnly: true },
]

export default function Shell({
  user,
  children,
}: {
  user: ShellUser
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const router = useRouter()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [teams, setTeams] = useState<TeamInfo[]>([])
  const [currentTeamId, setCurrentTeamId] = useState<number | null>(null)
  const [showJoin, setShowJoin] = useState(false)
  const [inviteCode, setInviteCode] = useState('')
  const [joinError, setJoinError] = useState('')
  const [joining, setJoining] = useState(false)
  const [switchingId, setSwitchingId] = useState<number | null>(null)

  const isAdmin = user.role === 'super_admin' || user.role === 'admin'

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    router.replace('/login')
  }

  const loadTeams = useCallback(async () => {
    const res = await fetch('/api/teams')
    const data = await res.json()
    if (data.ok) {
      setTeams(data.data.teams)
    }
  }, [])

  useEffect(() => {
    loadTeams()
  }, [loadTeams])

  async function joinTeam() {
    if (!inviteCode.trim()) return
    setJoining(true)
    setJoinError('')
    const res = await fetch('/api/teams/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inviteCode: inviteCode.trim() }),
    })
    const data = await res.json()
    if (!res.ok || !data.ok) {
      setJoinError(data.error ?? '加入失败')
    } else {
      setInviteCode('')
      setShowJoin(false)
      loadTeams()
      switchTeam(data.data.team.id)
    }
    setJoining(false)
  }

  async function switchTeam(teamId: number) {
    setSwitchingId(teamId)
    const res = await fetch('/api/teams/switch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ teamId }),
    })
    const data = await res.json()
    if (data.ok) {
      setCurrentTeamId(teamId)
      router.refresh()
    }
    setSwitchingId(null)
  }

  const filteredNav = navItems.filter((item) => !item.adminOnly || isAdmin)

  const currentTeam = teams.find((t) => t.id === currentTeamId)

  return (
    <div className="flex min-h-screen">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-60 flex-col border-r bg-background transition-transform lg:static lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-14 items-center gap-2 border-b px-4">
          <CalendarCheck className="h-5 w-5 text-primary" />
          <span className="font-semibold">SmartRoster</span>
          <button
            className="ml-auto rounded p-1 hover:bg-muted lg:hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {filteredNav.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(item.href + '/')
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  'flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors',
                  isActive
                    ? 'bg-primary/10 text-primary font-medium'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
            )
          })}
        </nav>

        {/* Team section */}
        <div className="border-t p-3 space-y-2">
          <p className="text-xs font-medium text-muted-foreground px-1">团队</p>
          {teams.length === 0 ? (
            <p className="text-xs text-muted-foreground px-1">暂无团队</p>
          ) : (
            <div className="space-y-1">
              {teams.map((team) => (
                <button
                  key={team.id}
                  disabled={switchingId === team.id}
                  onClick={() => switchTeam(team.id)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors',
                    currentTeamId === team.id
                      ? 'bg-primary/10 text-primary font-medium'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  <span className="truncate flex-1">{team.name}</span>
                  {currentTeamId === team.id && <Check className="h-3 w-3 shrink-0" />}
                </button>
              ))}
            </div>
          )}

          {showJoin ? (
            <div className="space-y-1.5">
              <input
                className="flex h-8 w-full rounded-md border border-input bg-background px-2 py-1 text-xs"
                placeholder="输入邀请码"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && joinTeam()}
              />
              {joinError && (
                <p className="text-xs text-destructive">{joinError}</p>
              )}
              <div className="flex gap-1">
                <Button size="sm" className="h-7 text-xs" onClick={joinTeam} disabled={joining}>
                  加入
                </Button>
                <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { setShowJoin(false); setJoinError('') }}>
                  取消
                </Button>
              </div>
            </div>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-start text-xs"
              onClick={() => setShowJoin(true)}
            >
              <Plus className="mr-1 h-3 w-3" />
              加入团队
            </Button>
          )}
        </div>

        <div className="border-t p-3">
          <div className="rounded-md bg-muted/50 px-3 py-2">
            <p className="text-sm font-medium truncate">{user.displayName}</p>
            <p className="text-xs text-muted-foreground">
              {isAdmin ? '管理员' : '成员'} · {user.username}
            </p>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex flex-1 flex-col">
        {/* Top navbar */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-4 border-b bg-background px-4">
          <button
            className="rounded p-1.5 hover:bg-muted lg:hidden"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="flex-1" />

          {currentTeam && (
            <span className="text-sm text-muted-foreground hidden sm:block">
              {currentTeam.name}
            </span>
          )}

          <span className="text-sm text-muted-foreground hidden sm:block">
            {user.displayName}
          </span>

          <Button variant="outline" size="sm" onClick={logout}>
            <LogOut className="mr-2 h-4 w-4" />
            退出
          </Button>
        </header>

        <main className="flex-1 p-4 pb-20 md:p-6 lg:pb-8 lg:p-8">{children}</main>

        {/* Mobile bottom tab bar */}
        <nav className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t bg-background pb-safe lg:hidden">
          {filteredNav.slice(0, 5).map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(item.href + '/')
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex flex-1 flex-col items-center gap-0.5 py-2 text-xs transition-colors touch-target',
                  isActive
                    ? 'text-primary font-medium'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <item.icon className="h-5 w-5" />
                <span className="text-[10px]">{item.label}</span>
              </Link>
            )
          })}
        </nav>
      </div>
    </div>
  )
}
