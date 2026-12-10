import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/use-auth";
import { getAdminDashboardMetrics, updateSubscriptionPlanPrice } from "@/lib/ascend.functions";

export const Route = createFileRoute("/app/admin")({
  head: () => ({
    meta: [
      { title: "Admin Dashboard — ASCEND" },
      { name: "description", content: "Subscription metrics, retention, MRR/ARR, and pricing configuration." },
      { property: "og:title", content: "Admin Dashboard — ASCEND" },
      { property: "og:description", content: "Subscription metrics, retention, MRR/ARR, and pricing configuration." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminDashboardPage,
});

function AdminDashboardPage() {
  const { entitlement } = useAuth();
  const queryClient = useQueryClient();
  const updatePriceFn = useServerFn(updateSubscriptionPlanPrice);
  const [priceEdits, setPriceEdits] = useState<Record<string, string>>({});

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-metrics"],
    enabled: entitlement.isAdmin,
    queryFn: () => getAdminDashboardMetrics(),
  });

  if (!entitlement.isAdmin) {
    return (
      <Card className="mx-auto max-w-lg text-center">
        <CardHeader>
          <ShieldAlert className="mx-auto h-8 w-8 text-destructive" />
          <CardTitle>Admin access required</CardTitle>
          <CardDescription>
            This dashboard is restricted to accounts with the admin role.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading admin metrics...</p>;
  if (error || !data) return <p className="text-sm text-destructive">Failed to load admin metrics.</p>;

  const savePlanPrice = async (planId: "free" | "pro_monthly" | "pro_yearly", currentPrice: number) => {
    const raw = priceEdits[planId] ?? String(currentPrice);
    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0) {
      toast.error("Enter a valid non-negative PLN price.");
      return;
    }
    try {
      await updatePriceFn({ data: { planId, pricePln: num } });
      toast.success(`Updated ${planId} price to ${num.toFixed(2)} PLN`);
      await queryClient.invalidateQueries({ queryKey: ["admin-metrics"] });
      await queryClient.invalidateQueries({ queryKey: ["public-plans"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update price");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-6 w-6 text-primary" />
        <div>
          <h1 className="text-3xl font-bold">Admin Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Live subscription business metrics and PLN plan pricing configuration.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Users</CardDescription>
            <CardTitle className="font-tabular text-3xl">{data.totalUsers}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            DAU: {data.dau} · MAU: {data.mau}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Subscribers</CardDescription>
            <CardTitle className="font-tabular text-3xl">{data.proSubscribers} Pro</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {data.freeSubscribers} Free · {data.conversionRate}% conversion
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>MRR / ARR</CardDescription>
            <CardTitle className="font-tabular text-3xl">{data.mrr.toFixed(2)} PLN</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            ARR: {data.arr.toFixed(2)} PLN
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Retention & Churn</CardDescription>
            <CardTitle className="font-tabular text-3xl">{data.retentionRate}%</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Churn: {data.churnRate}% · Avg habits/user: {data.avgHabitsPerUser}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Subscription Revenue Trend (MRR in PLN)</CardTitle>
        </CardHeader>
        <CardContent className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.revenueTrend}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="mrrPln" fill="var(--color-chart-1)" radius={[4, 4, 0, 0]} name="MRR (PLN)" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Most-Used Features</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {data.mostUsedFeatures.map((f) => (
              <div key={f.feature} className="flex justify-between rounded-md bg-surface-subtle px-3 py-2">
                <span>{f.feature}</span>
                <span className="font-tabular font-semibold">{f.count}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Most-Created Habits</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {data.topHabits.length === 0 ? (
              <p className="text-muted-foreground">No habits created yet.</p>
            ) : (
              data.topHabits.map((h) => (
                <div key={h.title} className="flex justify-between rounded-md bg-surface-subtle px-3 py-2">
                  <span>{h.title}</span>
                  <span className="font-tabular font-semibold">{h.count}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Configurable Subscription Pricing (PLN)</CardTitle>
          <CardDescription>Changes update the live database and paywall immediately.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {data.plans.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
              <div>
                <p className="font-medium">{p.name}</p>
                <p className="text-xs text-muted-foreground">Billing: {p.billing_period}</p>
              </div>
              <div className="flex items-center gap-2">
                <Input
                  className="font-tabular w-28"
                  type="number"
                  step="0.01"
                  min="0"
                  value={priceEdits[p.id] ?? String(p.price_pln)}
                  onChange={(e) => setPriceEdits((prev) => ({ ...prev, [p.id]: e.target.value }))}
                />
                <span className="text-xs text-muted-foreground">PLN</span>
                <Button
                  size="sm"
                  onClick={() => savePlanPrice(p.id as "free" | "pro_monthly" | "pro_yearly", p.price_pln)}
                >
                  Save
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}