import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

function createPublicSupabase() {
  const url = process.env["SUPABASE_URL"] ?? import.meta.env["VITE_SUPABASE_URL"];
  const key =
    process.env["SUPABASE_PUBLISHABLE_KEY"] ?? import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Database connection is not configured");

  const isOpaque = key.startsWith("sb_publishable_") || key.startsWith("sb_secret_");
  return createClient<Database>(url, key, {
    global: {
      fetch: (input, init) => {
        const headers = new Headers(
          typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
        );
        if (init?.headers) {
          new Headers(init.headers).forEach((v, k) => headers.set(k, v));
        }
        if (isOpaque && headers.get("Authorization") === `Bearer ${key}`) {
          headers.delete("Authorization");
        }
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export interface PublicPlanDto {
  id: string;
  name: string;
  billing_period: string;
  price_pln: number;
  currency: string;
  max_active_habits: number | null;
  max_active_goals: number | null;
  features: string[];
  sort_order: number;
}

export const getPublicPlans = createServerFn({ method: "GET" }).handler(
  async (): Promise<PublicPlanDto[]> => {
    const supabase = createPublicSupabase();
    const { data, error } = await supabase
      .from("subscription_plans")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true });

    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      billing_period: row.billing_period,
      price_pln: Number(row.price_pln),
      currency: row.currency,
      max_active_habits: row.max_active_habits,
      max_active_goals: row.max_active_goals,
      features: Array.isArray(row.features) ? row.features.map(String) : [],
      sort_order: row.sort_order,
    }));
  },
);

export const verifySubscriptionStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    const [{ data: ent }, { data: roles }, { data: plans }] = await Promise.all([
      supabase
        .from("subscription_entitlements")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", userId),
      supabase.from("subscription_plans").select("*").order("sort_order", { ascending: true }),
    ]);

    const planId = ent?.plan_id ?? "free";
    const status = ent?.status ?? "active";
    const periodEnd = ent?.current_period_end ?? null;
    const isExpired = periodEnd ? new Date(periodEnd).getTime() <= Date.now() : false;
    // Paywall removed: every user gets full access to all premium tools.
    const isPro = true;

    const isAdmin = (roles ?? []).some((r) => r.role === "admin");

    return {
      planId: planId === "free" ? "pro_yearly" : planId,
      status: isExpired ? "active" : status,
      provider: ent?.provider ?? "system",
      currentPeriodEnd: periodEnd,
      cancelAtPeriodEnd: ent?.cancel_at_period_end ?? false,
      isPro,
      isAdmin,
      limits: {
        maxActiveHabits: null as number | null,
        maxActiveGoals: null as number | null,
      },
    };
  });

export const restoreSubscriptionCheck = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const rcKey = process.env["REVENUECAT_SECRET_API_KEY"];

    if (rcKey) {
      const res = await fetch(
        `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`,
        {
          headers: {
            Authorization: `Bearer ${rcKey}`,
            Accept: "application/json",
          },
        },
      );
      if (res.ok) {
        const payload = (await res.json()) as {
          subscriber?: {
            entitlements?: Record<
              string,
              { expires_date?: string | null; product_identifier?: string }
            >;
          };
        };
        const proEnt = payload.subscriber?.entitlements?.["pro"];
        if (proEnt) {
          const expires = proEnt.expires_date ?? null;
          const active = !expires || new Date(expires).getTime() > Date.now();
          const planId = proEnt.product_identifier?.includes("year")
            ? "pro_yearly"
            : "pro_monthly";
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          await supabaseAdmin.from("subscription_entitlements").upsert(
            {
              user_id: userId,
              plan_id: active ? planId : "free",
              status: active ? "active" : "expired",
              provider: "revenuecat_apple",
              current_period_end: expires,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id" },
          );
          return {
            restored: active,
            source: "revenuecat",
            message: active
              ? "ASCEND Pro subscription verified and restored."
              : "No active Pro subscription found on your RevenueCat account.",
          };
        }
      }
    }

    const { data: ent } = await supabase
      .from("subscription_entitlements")
      .select("plan_id, status, current_period_end")
      .eq("user_id", userId)
      .maybeSingle();

    const activePro =
      ent &&
      (ent.plan_id === "pro_monthly" || ent.plan_id === "pro_yearly") &&
      ent.status === "active";

    return {
      restored: Boolean(activePro),
      source: "database",
      message: activePro
        ? "Your ASCEND Pro entitlement is active and synced."
        : "No active App Store or Google Play subscription found for this account yet.",
    };
  });

export const getAdminDashboardMetrics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: hasAdmin, error: roleErr } = await supabase.rpc("has_role", {
      _user_id: userId,
      _role: "admin",
    });
    if (roleErr || !hasAdmin) {
      throw new Error("Forbidden: Admin access required.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [
      { data: profiles },
      { data: entitlements },
      { data: plans },
      { data: habits },
      { data: habitLogs },
      { data: tasks },
      { data: goals },
      { data: routines },
    ] = await Promise.all([
      supabaseAdmin.from("profiles").select("id, created_at"),
      supabaseAdmin.from("subscription_entitlements").select("user_id, plan_id, status, created_at, updated_at"),
      supabaseAdmin.from("subscription_plans").select("*").order("sort_order"),
      supabaseAdmin.from("habits").select("id, user_id, title, is_active"),
      supabaseAdmin.from("habit_logs").select("user_id, log_date"),
      supabaseAdmin.from("tasks").select("id, user_id, updated_at"),
      supabaseAdmin.from("goals").select("id, user_id"),
      supabaseAdmin.from("routines").select("id, user_id"),
    ]);

    const totalUsers = profiles?.length ?? 0;
    const planMap = new Map((plans ?? []).map((p) => [p.id, Number(p.price_pln)]));
    const monthlyPrice = planMap.get("pro_monthly") ?? 24.99;
    const yearlyPrice = planMap.get("pro_yearly") ?? 149.99;

    const ents = entitlements ?? [];
    const activeProMonthly = ents.filter((e) => e.plan_id === "pro_monthly" && e.status === "active").length;
    const activeProYearly = ents.filter((e) => e.plan_id === "pro_yearly" && e.status === "active").length;
    const proSubscribers = activeProMonthly + activeProYearly;
    const cancelledOrExpiredPro = ents.filter(
      (e) => (e.plan_id === "pro_monthly" || e.plan_id === "pro_yearly") && (e.status === "cancelled" || e.status === "expired"),
    ).length;
    const freeSubscribers = Math.max(0, totalUsers - proSubscribers);

    const mrr = Number((activeProMonthly * monthlyPrice + activeProYearly * (yearlyPrice / 12)).toFixed(2));
    const arr = Number((mrr * 12).toFixed(2));
    const conversionRate = totalUsers > 0 ? Number(((proSubscribers / totalUsers) * 100).toFixed(1)) : 0;
    const churnRate =
      proSubscribers + cancelledOrExpiredPro > 0
        ? Number(((cancelledOrExpiredPro / (proSubscribers + cancelledOrExpiredPro)) * 100).toFixed(1))
        : 0;

    const today = new Date().toISOString().slice(0, 10);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
    const dauSet = new Set<string>();
    const mauSet = new Set<string>();

    for (const log of habitLogs ?? []) {
      if (log.log_date === today) dauSet.add(log.user_id);
      if (log.log_date >= thirtyDaysAgo) mauSet.add(log.user_id);
    }
    for (const t of tasks ?? []) {
      const d = t.updated_at.slice(0, 10);
      if (d === today) dauSet.add(t.user_id);
      if (d >= thirtyDaysAgo) mauSet.add(t.user_id);
    }

    const retentionRate = totalUsers > 0 ? Number(((mauSet.size / totalUsers) * 100).toFixed(1)) : 0;
    const avgHabitsPerUser =
      totalUsers > 0 ? Number(((habits?.length ?? 0) / totalUsers).toFixed(1)) : 0;

    const habitTitleCounts = new Map<string, number>();
    for (const h of habits ?? []) {
      const key = h.title.trim();
      if (key) habitTitleCounts.set(key, (habitTitleCounts.get(key) ?? 0) + 1);
    }
    const topHabits = Array.from(habitTitleCounts.entries())
      .map(([title, count]) => ({ title, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const mostUsedFeatures = [
      { feature: "Habit Check-ins", count: habitLogs?.length ?? 0 },
      { feature: "Tasks Managed", count: tasks?.length ?? 0 },
      { feature: "Active Habits", count: (habits ?? []).filter((h) => h.is_active).length },
      { feature: "Goals Tracked", count: goals?.length ?? 0 },
      { feature: "Routines Built", count: routines?.length ?? 0 },
    ].sort((a, b) => b.count - a.count);

    // Group revenue trend by YYYY-MM from subscription_entitlements
    const monthlyRevMap = new Map<string, number>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      monthlyRevMap.set(key, 0);
    }
    for (const e of ents) {
      if (e.status === "active" && (e.plan_id === "pro_monthly" || e.plan_id === "pro_yearly")) {
        const createdMonth = e.created_at.slice(0, 7);
        const monthlyContribution = e.plan_id === "pro_yearly" ? yearlyPrice / 12 : monthlyPrice;
        for (const [m, val] of monthlyRevMap.entries()) {
          if (m >= createdMonth) {
            monthlyRevMap.set(m, Number((val + monthlyContribution).toFixed(2)));
          }
        }
      }
    }
    const revenueTrend = Array.from(monthlyRevMap.entries()).map(([month, mrrPln]) => ({
      month,
      mrrPln,
    }));

    return {
      totalUsers,
      dau: dauSet.size,
      mau: mauSet.size,
      freeSubscribers,
      proSubscribers,
      mrr,
      arr,
      conversionRate,
      churnRate,
      retentionRate,
      avgHabitsPerUser,
      mostUsedFeatures,
      topHabits,
      revenueTrend,
      plans: (plans ?? []).map((p) => ({
        id: p.id,
        name: p.name,
        billing_period: p.billing_period,
        price_pln: Number(p.price_pln),
        max_active_habits: p.max_active_habits,
        max_active_goals: p.max_active_goals,
      })),
    };
  });

export const updateSubscriptionPlanPrice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      planId: z.enum(["free", "pro_monthly", "pro_yearly"]),
      pricePln: z.number().min(0).max(9999),
    }),
  )
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const { data: hasAdmin } = await supabase.rpc("has_role", {
      _user_id: userId,
      _role: "admin",
    });
    if (!hasAdmin) throw new Error("Forbidden: Admin access required.");

    const { error } = await supabase
      .from("subscription_plans")
      .update({ price_pln: data.pricePln, updated_at: new Date().toISOString() })
      .eq("id", data.planId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });