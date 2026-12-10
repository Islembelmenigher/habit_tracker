import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  BarChart3,
  Check,
  Crown,
  Flame,
  Palette,
  RefreshCw,
  ShieldCheck,
  Star,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getPublicPlans, restoreSubscriptionCheck } from "@/lib/ascend.functions";
import { useAuth } from "@/hooks/use-auth";

const plansQueryOptions = queryOptions({
  queryKey: ["public-plans"],
  queryFn: () => getPublicPlans(),
});

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "ASCEND Pro — Pricing & Subscription" },
      {
        name: "description",
        content: "Compare ASCEND Free (0 PLN) and ASCEND Pro Monthly (24.99 PLN) or Yearly (149.99 PLN).",
      },
      { property: "og:title", content: "ASCEND Pro — Pricing & Subscription" },
      {
        property: "og:description",
        content: "Compare ASCEND Free (0 PLN) and ASCEND Pro Monthly (24.99 PLN) or Yearly (149.99 PLN).",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(plansQueryOptions),
  component: PricingPage,
});

const COMPARISON_ROWS = [
  { label: "Active habits", free: "Up to 5", pro: "Unlimited" },
  { label: "Active goals & milestones", free: "Up to 3 goals", pro: "Unlimited goals & milestones" },
  { label: "Tasks, categories & routines", free: "Basic daily planner", pro: "Unlimited + templates & recurring" },
  { label: "Historical analytics", free: "7-day weekly stats", pro: "7d, 30d, 90d & yearly reports" },
  { label: "Calendar heatmaps & peak hours", free: false, pro: true },
  { label: "Best weekdays & period comparison", free: false, pro: true },
  { label: "Themes & custom accent colors", free: "2 standard themes", pro: "All themes + 5 accents + layouts" },
  { label: "CSV export & PDF productivity reports", free: false, pro: true },
  { label: "Custom 30/90-day challenges", free: false, pro: true },
];

const PRO_MILESTONES = [
  {
    icon: Check,
    title: "Remove Free tier caps immediately",
    body: "Track unlimited habits, goals, milestones, and recurring routines without limits.",
    active: true,
  },
  {
    icon: BarChart3,
    title: "Unlock 30d, 90d & yearly analytics",
    body: "Inspect full historical trends, calendar heatmaps, best weekdays, and peak hours.",
    active: true,
  },
  {
    icon: Palette,
    title: "Obsidian theme & custom accents",
    body: "Personalize your workspace with Obsidian Focus, Sandstone, and 5 accent palettes.",
    active: false,
  },
  {
    icon: Star,
    title: "Export CSV & printable PDF reports",
    body: "Download your raw performance history or print clean weekly and monthly reports.",
    active: false,
  },
];

function PricingPage() {
  const { data: plans } = useSuspenseQuery(plansQueryOptions);
  const { user, entitlement, refreshAccount } = useAuth();
  const [selectedBilling, setSelectedBilling] = useState<"yearly" | "monthly">("yearly");
  const [restoring, setRestoring] = useState(false);
  const restoreFn = useServerFn(restoreSubscriptionCheck);

  const monthlyPlan = plans.find((p) => p.billing_period === "monthly");
  const yearlyPlan = plans.find((p) => p.billing_period === "yearly");
  const monthlyPrice = monthlyPlan?.price_pln ?? 24.99;
  const yearlyPrice = yearlyPlan?.price_pln ?? 149.99;
  const monthlyEquivalent = (yearlyPrice / 12).toFixed(2);
  const yearlySavingsPct = Math.round((1 - yearlyPrice / (monthlyPrice * 12)) * 100);

  const handlePurchase = () => {
    if (!user) {
      toast.info("Opening your workspace…");
      return;
    }
    toast.info(
      "RevenueCat / App Store & Google Play checkout connects here once mobile store credentials or web billing are linked.",
    );
  };

  const handleRestore = async () => {
    if (!user) {
      toast.error("Please sign in to restore purchases.");
      return;
    }
    setRestoring(true);
    try {
      const res = await restoreFn();
      await refreshAccount();
      if (res.restored) {
        toast.success(res.message);
      } else {
        toast.info(res.message);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not verify purchases.");
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="min-h-screen bg-background px-4 py-10 text-foreground lg:px-8">
      <div className="mx-auto max-w-5xl space-y-10">
        <div className="flex items-center justify-between">
          <Link to={user ? "/app" : "/"} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" />
            {user ? "Back to Workspace" : "Back to Home"}
          </Link>
          {user && (
            <Badge variant={entitlement.isPro ? "default" : "secondary"} className="rounded-full px-3 py-1">
              Current plan: {entitlement.isPro ? entitlement.planId.replace("_", " ").toUpperCase() : "Free (0 PLN)"}
            </Badge>
          )}
        </div>

        <div className="obsidian-spotlight overflow-hidden rounded-3xl p-6 sm:p-10">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="space-y-6 lg:col-span-6">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-obsidian-border bg-obsidian-card px-3 py-1 text-xs font-semibold text-primary-glow">
                <Crown className="h-3.5 w-3.5" />
                ASCEND PRO
              </div>
              <div>
                <h1 className="text-3xl font-bold leading-tight tracking-tight text-obsidian-foreground sm:text-4xl">
                  Your premium experience
                </h1>
                <p className="mt-1 text-2xl font-bold tracking-tight text-primary-glow sm:text-3xl">
                  Starts here
                </p>
              </div>

              <div className="relative space-y-5 pl-1">
                <div className="absolute bottom-4 left-[17px] top-4 w-px bg-obsidian-border" />
                {PRO_MILESTONES.map((step) => {
                  const Icon = step.icon;
                  return (
                    <div key={step.title} className="relative flex items-start gap-4">
                      <span
                        className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${
                          step.active
                            ? "border-transparent bg-obsidian-foreground text-obsidian"
                            : "border-obsidian-border bg-obsidian-card text-obsidian-muted"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-obsidian-foreground">{step.title}</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-obsidian-muted">{step.body}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-5 lg:col-span-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setSelectedBilling("yearly")}
                  className={`relative flex flex-col justify-between rounded-2xl p-5 text-left transition-all ${
                    selectedBilling === "yearly"
                      ? "bg-violet-gradient border border-transparent text-primary-foreground"
                      : "border border-obsidian-border bg-obsidian-card/80 text-obsidian-foreground hover:border-primary-glow/50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider opacity-90">
                      Yearly · Save {yearlySavingsPct}%
                    </span>
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                        selectedBilling === "yearly"
                          ? "border-transparent bg-obsidian-foreground text-obsidian"
                          : "border-obsidian-border"
                      }`}
                    >
                      {selectedBilling === "yearly" && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                  </div>
                  <div className="mt-6">
                    <div className="font-tabular text-2xl font-bold">{yearlyPrice.toFixed(2)} PLN</div>
                    <p className="mt-1 text-xs opacity-85">
                      {monthlyEquivalent} PLN/month billed annually
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedBilling("monthly")}
                  className={`relative flex flex-col justify-between rounded-2xl p-5 text-left transition-all ${
                    selectedBilling === "monthly"
                      ? "bg-violet-gradient border border-transparent text-primary-foreground"
                      : "border border-obsidian-border bg-obsidian-card/80 text-obsidian-foreground hover:border-primary-glow/50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider opacity-90">
                      Monthly · Flexible
                    </span>
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                        selectedBilling === "monthly"
                          ? "border-transparent bg-obsidian-foreground text-obsidian"
                          : "border-obsidian-border"
                      }`}
                    >
                      {selectedBilling === "monthly" && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                  </div>
                  <div className="mt-6">
                    <div className="font-tabular text-2xl font-bold">{monthlyPrice.toFixed(2)} PLN</div>
                    <p className="mt-1 text-xs opacity-85">Billed monthly · Cancel anytime</p>
                  </div>
                </button>
              </div>

              <div className="space-y-3 pt-1">
                {user ? (
                  <Button
                    size="lg"
                    onClick={handlePurchase}
                    disabled={entitlement.isPro}
                    className="btn-luminous h-12 w-full rounded-full border-0 text-sm font-semibold"
                  >
                    {entitlement.isPro
                      ? "ASCEND Pro Active"
                      : selectedBilling === "yearly"
                        ? `Continue with Yearly — ${yearlyPrice.toFixed(2)} PLN/yr`
                        : `Continue with Monthly — ${monthlyPrice.toFixed(2)} PLN/mo`}
                  </Button>
                ) : (
                  <Link to="/app" className="block">
                    <Button size="lg" className="btn-luminous h-12 w-full rounded-full border-0 text-sm font-semibold">
                      Open ASCEND
                    </Button>
                  </Link>
                )}

                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleRestore}
                  disabled={restoring}
                  className="w-full rounded-full text-xs text-obsidian-muted hover:bg-obsidian-card hover:text-obsidian-foreground"
                >
                  <RefreshCw className={`mr-2 h-3.5 w-3.5 ${restoring ? "animate-spin" : ""}`} />
                  Restore Purchases
                </Button>
              </div>

              <div className="space-y-2 border-t border-obsidian-border pt-4 text-center text-[11px] text-obsidian-muted">
                <p>
                  Free tier stays 0 PLN forever. Pro subscriptions renew automatically unless
                  cancelled at least 24 hours before renewal. Verified server-side via RevenueCat.
                  {entitlement.currentPeriodEnd && (
                    <> Current period ends {new Date(entitlement.currentPeriodEnd).toLocaleDateString()}.</>
                  )}
                </p>
                <div className="flex items-center justify-center gap-4">
                  <span className="inline-flex items-center gap-1 text-obsidian-foreground/85">
                    <ShieldCheck className="h-3.5 w-3.5 text-primary-glow" /> Server-verified
                  </span>
                  <Link to="/terms" className="underline hover:text-obsidian-foreground">Terms</Link>
                  <Link to="/privacy" className="underline hover:text-obsidian-foreground">Privacy</Link>
                </div>
              </div>
            </div>
          </div>
        </div>

        <Card className="surface-card rounded-2xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-primary" /> Free vs. ASCEND Pro
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-3 font-medium">Feature</th>
                  <th className="py-3 font-medium">Free (0 PLN)</th>
                  <th className="py-3 font-medium text-primary">ASCEND Pro</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.label}>
                    <td className="py-3 font-medium">{row.label}</td>
                    <td className="py-3 text-muted-foreground">
                      {typeof row.free === "boolean" ? (
                        row.free ? <Check className="h-4 w-4 text-success" /> : <X className="h-4 w-4 text-muted-foreground/50" />
                      ) : (
                        row.free
                      )}
                    </td>
                    <td className="py-3 font-medium">
                      {typeof row.pro === "boolean" ? (
                        <Check className="h-4 w-4 text-success" />
                      ) : (
                        row.pro
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}