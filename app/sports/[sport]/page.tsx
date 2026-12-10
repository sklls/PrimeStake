import Link from 'next/link'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { notFound, redirect } from 'next/navigation'
import { SPORTS, SportType, hasFantasy } from '@/lib/sports'
import { ArrowRight, BarChart3, Users, type LucideIcon } from 'lucide-react'
import SportIcon from '@/components/ui/SportIcon'

export const dynamic = 'force-dynamic'

function ModeCard({
  href, icon: Icon, title, subtitle, meta,
}: {
  href: string; icon: LucideIcon; title: string; subtitle: string; meta: string
}) {
  return (
    <Link
      href={href}
      className="group flex h-full flex-col rounded-xl border bg-card p-5 shadow-card transition-colors hover:border-foreground/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-center justify-between">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-muted text-foreground">
          <Icon className="h-[18px] w-[18px]" />
        </span>
        <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
      </div>
      <h2 className="mt-4 text-base font-semibold">{title}</h2>
      <p className="mt-1 flex-1 text-sm text-muted-foreground">{subtitle}</p>
      <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">{meta}</p>
    </Link>
  )
}

export default async function SportPage({ params }: { params: Promise<{ sport: string }> }) {
  const sport = (await params).sport as SportType
  if (!SPORTS[sport]) notFound()

  // The other four sports have nothing to choose between.
  if (!hasFantasy(sport)) redirect(`/sports/${sport}/betting`)

  const supabase = await createServerSupabaseClient()

  const { data: matches } = await supabase
    .from('matches')
    .select('id, markets(status)')
    .eq('sport', sport)

  const matchIds = (matches ?? []).map(m => m.id)
  const openMarkets = (matches ?? []).reduce(
    (n, m) => n + ((m.markets ?? []) as { status: string }[]).filter(k => k.status === 'open').length, 0)

  let openContests = 0
  if (matchIds.length > 0) {
    const { count } = await supabase
      .from('contests')
      .select('*', { count: 'exact', head: true })
      .in('match_id', matchIds)
      .eq('status', 'open')
      .gt('locks_at', new Date().toISOString())
    openContests = count ?? 0
  }

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <Link href="/" className="text-sm text-muted-foreground transition-colors hover:text-foreground">← Markets</Link>
        <h1 className="flex items-center gap-2.5 text-2xl font-semibold tracking-tight">
          <SportIcon sport={sport} className="h-6 w-6 text-muted-foreground" />
          {SPORTS[sport].label}
        </h1>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <ModeCard
          href={`/sports/${sport}/betting`}
          icon={BarChart3}
          title="Prediction markets"
          subtitle="Back an outcome. Everyone who called it right shares the pool."
          meta={openMarkets > 0
            ? `${openMarkets} market${openMarkets > 1 ? 's' : ''} open`
            : 'No open markets'}
        />
        <ModeCard
          href={`/sports/${sport}/fantasy`}
          icon={Users}
          title="Fantasy"
          subtitle="Pick 11 players, score points from the real match, climb the table."
          meta={openContests > 0
            ? `${openContests} contest${openContests > 1 ? 's' : ''} open`
            : 'No contests open'}
        />
      </div>
    </div>
  )
}
