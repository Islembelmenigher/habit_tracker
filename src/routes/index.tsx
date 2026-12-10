import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight, BarChart3, Check, Flame, Shield, Sliders, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getPublicPlans } from "@/lib/ascend.functions";
import { useAuth } from "@/hooks/use-auth";

const plansQueryOptions = queryOptions({
  queryKey: ["public-plans"],
  queryFn: () => getPublicPlans(),
});

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ASCEND — Habit, Task & Performance Analytics" },
      {
        name: "description",
        content:
          "Build lasting habits, finish scheduled tasks, and inspect real historical analytics with transparent productivity scoring.",
      },
      { property: "og:title", content: "ASCEND — Habit, Task & Performance Analytics" },
      {
        property: "og:description",
        content:
          "Build lasting habits, finish scheduled tasks, and inspect real historical analytics with transparent productivity scoring.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(plansQueryOptions),
  component: LandingPage,
});

function LandingPage() {
  const { data: plans } = useSuspenseQuery(plansQueryOptions);
  const { user, displayName } = useAuth();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-card/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="bg-violet-gradient flex h-9 w-9 items-center justify-center rounded-xl font-bold text-primary-foreground">
              A
            </span>
            <span className="text-lg font-bold tracking-tight">ASCEND</span>
          </Link>
          <nav className="flex items-center gap-2 sm:gap-4">
            <Link to="/pricing" className="text-sm font-medium text-muted-foreground hover:text-foreground">
              Pricing
            </Link>
            {user ? (
              <Link to="/app">
                <Button size="sm" className="bg-violet-gradient rounded-full border-0 px-4 text-primary-foreground">
                  Open App ({displayName})
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/app">
                  <Button size="sm" className="bg-violet-gradient rounded-full border-0 px-4 text-primary-foreground">
                    Start Free
                  </Button>
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 pb-14 pt-8 lg:px-8 lg:pt-12">
        <div className="obsidian-spotlight overflow-hidden rounded-3xl px-6 py-14 sm:px-12 lg:py-20">
          <div className="mx-auto max-w-3xl space-y-6 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary-glow">
              Discipline Measured Honestly
            </p>
            <h1 className="text-4xl font-bold leading-[1.06] tracking-tight text-obsidian-foreground sm:text-6xl">
              Execute your day. Measure every streak with real data.
            </h1>
            <p className="mx-auto max-w-2xl text-base text-obsidian-muted sm:text-lg">
              ASCEND brings habits, daily time-blocking, goals, routines, and transparent performance
              analytics into one focused workspace—calculated strictly from your completed work.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-3">
              <Link to="/app">
                <Button size="lg" className="btn-luminous h-12 rounded-full border-0 px-7 font-semibold">
                  {user ? "Open Workspace" : "Get Started Free"}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
              <Link to="/pricing">
                <Button
                  size="lg"
                  variant="outline"
                  className="h-12 rounded-full border-obsidian-border bg-obsidian-card/70 px-6 text-obsidian-foreground hover:bg-obsidian-card hover:text-obsidian-foreground"
                >
                  Compare Free &amp; Pro (PLN)
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="py-12">
        <div className="mx-auto grid max-w-6xl gap-5 px-4 md:grid-cols-2 lg:grid-cols-4 lg:px-8">
          <div className="surface-card space-y-2.5 rounded-2xl border border-border bg-card p-5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-primary">
              <Flame className="h-4 w-4" />
            </span>
            <h2 className="text-base font-semibold">Habit &amp; Streak Engine</h2>
            <p className="text-sm text-muted-foreground">
              Daily schedules, streak records, custom challenges, and XP milestones.
            </p>
          </div>
          <div className="surface-card space-y-2.5 rounded-2xl border border-border bg-card p-5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-primary">
              <BarChart3 className="h-4 w-4" />
            </span>
            <h2 className="text-base font-semibold">Advanced Analytics</h2>
            <p className="text-sm text-muted-foreground">
              7d, 30d, 90d, and yearly reports, heatmaps, best weekdays, and peak hours.
            </p>
          </div>
          <div className="surface-card space-y-2.5 rounded-2xl border border-border bg-card p-5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-primary">
              <Target className="h-4 w-4" />
            </span>
            <h2 className="text-base font-semibold">Transparent Scoring</h2>
            <p className="text-sm text-muted-foreground">
              Fair 0–100 productivity score weighted by completion rate, never inflated by volume.
            </p>
          </div>
          <div className="surface-card space-y-2.5 rounded-2xl border border-border bg-card p-5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-primary">
              <Sliders className="h-4 w-4" />
            </span>
            <h2 className="text-base font-semibold">Full Customization</h2>
            <p className="text-sm text-muted-foreground">
              Obsidian &amp; light themes, custom accent colors, flexible layouts, CSV &amp; PDF exports.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 lg:px-8">
        <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-3xl font-bold">Choose a plan that fits your routine</h2>
            <p className="mt-2 text-muted-foreground">
              Start with the essentials for free. Move to Pro when you need unlimited planning,
              longer-term history, and deeper progress reports.
            </p>
          </div>
          <Link to="/pricing" className="text-sm font-medium text-primary hover:underline">
            Compare all features →
          </Link>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {plans.map((plan) => {
            const isYearly = plan.billing_period === "yearly";
            return (
              <Card
                key={plan.id}
                className={`surface-card rounded-2xl ${isYearly ? "border-primary ring-2 ring-primary/30" : ""}`}
              >
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-lg">{plan.name}</CardTitle>
                    {isYearly && <Badge className="rounded-full">Save 50%</Badge>}
                  </div>
                  <div className="pt-2">
                    <span className="font-tabular text-3xl font-bold">
                      {plan.price_pln === 0 ? "0" : plan.price_pln.toFixed(2)} {plan.currency}
                    </span>
                    <span className="ml-1 text-sm text-muted-foreground">
                      {plan.billing_period === "monthly"
                        ? "/ month"
                        : plan.billing_period === "yearly"
                          ? "/ year"
                          : "forever"}
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <ul className="space-y-2 text-sm">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <Link to="/app" className="block pt-2">
                    <Button
                      variant={isYearly ? "default" : "outline"}
                      className={`w-full rounded-xl ${isYearly ? "bg-violet-gradient border-0 text-primary-foreground" : ""}`}
                    >
                      {plan.billing_period === "free" ? "Start Free" : `Choose ${plan.name}`}
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      <footer className="border-t border-border py-8 text-sm text-muted-foreground">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 lg:px-8">
          <span className="flex items-center gap-2 font-medium text-foreground">
            <Shield className="h-4 w-4 text-primary" />
            ASCEND Productivity
          </span>
          <div className="flex gap-6">
            <Link to="/pricing" className="hover:text-foreground">Pricing</Link>
            <Link to="/terms" className="hover:text-foreground">Terms</Link>
            <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
