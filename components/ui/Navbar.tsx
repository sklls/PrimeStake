'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, usePathname } from 'next/navigation'
import { ChevronDown, LogOut, Wallet } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { formatCredits } from '@/lib/credits'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

type NavUser = { email: string | null; role?: string; name?: string | null; balance?: number | null }

export default function Navbar() {
  const router = useRouter()
  const pathname = usePathname()
  const supabase = createClient()
  const [user, setUser] = useState<NavUser | null>(null)

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return setUser(null)
      const { data: profile } = await supabase
        .from('profiles')
        .select('role, display_name, wallet_balance')
        .eq('id', user.id)
        .single()
      setUser({
        email: user.email ?? null,
        role: profile?.role,
        name: profile?.display_name ?? null,
        balance: profile?.wallet_balance ?? null,
      })
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) setUser(null)
    })
    return () => listener.subscription.unsubscribe()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  async function handleSignOut() {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const isActive = (href: string) => (href === '/' ? pathname === '/' || pathname.startsWith('/sports') : pathname.startsWith(href))

  const links: { href: string; label: string; show: boolean }[] = [
    { href: '/', label: 'Markets', show: true },
    { href: '/leaderboard', label: 'Leaderboard', show: true },
    { href: '/dashboard', label: 'Portfolio', show: !!user && user.role !== 'umpire' },
    { href: '/umpire', label: 'Score', show: user?.role === 'umpire' || user?.role === 'admin' },
    { href: '/admin', label: 'Admin', show: user?.role === 'admin' },
  ]

  const initial = (user?.name || user?.email || '?').trim().charAt(0).toUpperCase()

  return (
    <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 px-4">
        <Link href="/" className="flex h-14 items-center gap-2 text-[17px] font-semibold tracking-tight text-foreground">
          <span className="grid h-6 w-6 place-items-center rounded-md bg-primary text-[13px] font-bold text-primary-foreground">P</span>
          PrimeStake
        </Link>

        <nav className="order-last -mx-2 -mb-px flex h-11 w-[calc(100%+1rem)] items-stretch gap-1 overflow-x-auto sm:order-none sm:mx-0 sm:h-14 sm:w-auto">
          {links.filter(l => l.show).map(l => (
            <Link
              key={l.href}
              href={l.href}
              className={cn(
                'flex items-center border-b-2 px-2.5 text-sm font-medium transition-colors',
                isActive(l.href)
                  ? 'border-foreground text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              )}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          {user ? (
            <>
              {user.role !== 'umpire' && user.balance != null && (
                <Link
                  href="/dashboard"
                  className="hidden items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm hover:bg-muted sm:flex"
                >
                  <Wallet className="h-4 w-4 text-muted-foreground" />
                  <span className="font-medium tabular-nums">{formatCredits(Number(user.balance))}</span>
                </Link>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" className="gap-1.5 px-1.5">
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-muted text-xs font-semibold">
                      {initial}
                    </span>
                    <ChevronDown className="text-muted-foreground" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel className="truncate">{user.name || user.email}</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {user.role !== 'umpire' && (
                    <DropdownMenuItem asChild><Link href="/dashboard">Portfolio</Link></DropdownMenuItem>
                  )}
                  {user.role === 'admin' && (
                    <DropdownMenuItem asChild><Link href="/admin/ledger">Ledger</Link></DropdownMenuItem>
                  )}
                  <DropdownMenuItem asChild><Link href="/update-password">Change password</Link></DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={handleSignOut} className="text-destructive focus:text-destructive">
                    <LogOut /> Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm"><Link href="/login">Log in</Link></Button>
              <Button asChild size="sm"><Link href="/login?mode=signup">Sign up</Link></Button>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
