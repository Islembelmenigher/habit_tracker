import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { verifySubscriptionStatus } from "@/lib/ascend.functions";

export interface UserPreferencesState {
  theme: string;
  accent_color: string;
  dashboard_layout: string;
  visible_widgets: string[];
  week_starts_on: number;
  reminder_time: string;
}

export interface EntitlementState {
  planId: string;
  status: string;
  provider: string;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  isPro: boolean;
  isAdmin: boolean;
  limits: {
    maxActiveHabits: number | null;
    maxActiveGoals: number | null;
  };
}

interface AuthContextValue {
  user: User | null;
  displayName: string;
  loading: boolean;
  preferences: UserPreferencesState;
  entitlement: EntitlementState;
  refreshAccount: () => Promise<void>;
  applyTheme: (theme: string, accent: string) => void;
  signOut: () => Promise<void>;
}

const DEFAULT_PREFS: UserPreferencesState = {
  theme: "alpine",
  accent_color: "cobalt",
  dashboard_layout: "balanced",
  visible_widgets: ["score", "habits", "tasks", "goals", "routines"],
  week_starts_on: 1,
  reminder_time: "08:00",
};

const DEFAULT_ENTITLEMENT: EntitlementState = {
  planId: "free",
  status: "active",
  provider: "system",
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  isPro: false,
  isAdmin: false,
  limits: { maxActiveHabits: 5, maxActiveGoals: 3 },
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(true);
  const [preferences, setPreferences] = useState<UserPreferencesState>(DEFAULT_PREFS);
  const [entitlement, setEntitlement] = useState<EntitlementState>(DEFAULT_ENTITLEMENT);

  const queryClient = useQueryClient();
  const router = useRouter();
  const navigate = useNavigate();

  const applyTheme = useCallback((theme: string, accent: string) => {
    if (typeof document === "undefined") return;
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.setAttribute("data-accent", accent);
  }, []);

  const loadAccountState = useCallback(
    async (currentUser: User | null) => {
      if (!currentUser) {
        setDisplayName("");
        setPreferences(DEFAULT_PREFS);
        setEntitlement(DEFAULT_ENTITLEMENT);
        applyTheme("alpine", "cobalt");
        return;
      }

      const [{ data: profile }, { data: prefs }, entRes] = await Promise.all([
        supabase.from("profiles").select("display_name").eq("id", currentUser.id).maybeSingle(),
        supabase.from("user_preferences").select("*").eq("user_id", currentUser.id).maybeSingle(),
        verifySubscriptionStatus().catch(() => DEFAULT_ENTITLEMENT),
      ]);

      setDisplayName(
        profile?.display_name ||
          currentUser.email?.split("@")[0] ||
          "Member",
      );
      setEntitlement(entRes);

      const nextPrefs: UserPreferencesState = prefs
        ? {
            theme: prefs.theme,
            accent_color: prefs.accent_color,
            dashboard_layout: prefs.dashboard_layout,
            visible_widgets: Array.isArray(prefs.visible_widgets)
              ? prefs.visible_widgets.map(String)
              : DEFAULT_PREFS.visible_widgets,
            week_starts_on: prefs.week_starts_on,
            reminder_time: prefs.reminder_time,
          }
        : DEFAULT_PREFS;
      setPreferences(nextPrefs);
      applyTheme(nextPrefs.theme, nextPrefs.accent_color);
    },
    [applyTheme],
  );

  const refreshAccount = useCallback(async () => {
    const { data } = await supabase.auth.getUser();
    setUser(data.user ?? null);
    await loadAccountState(data.user ?? null);
  }, [loadAccountState]);

  useEffect(() => {
    let active = true;
    (async () => {
      let { data } = await supabase.auth.getUser();
      if (!data.user) {
        // No sign-in screen: every visitor gets an automatic guest account so their data saves.
        await supabase.auth.signInAnonymously();
        data = (await supabase.auth.getUser()).data;
      }
      return { data };
    })().then(({ data }) => {
      if (!active) return;
      setUser(data.user ?? null);
      loadAccountState(data.user ?? null).finally(() => {
        if (active) setLoading(false);
      });
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      void loadAccountState(nextUser);
      void router.invalidate();
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadAccountState, router]);

  const signOut = useCallback(async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    setUser(null);
    setEntitlement(DEFAULT_ENTITLEMENT);
    applyTheme("alpine", "cobalt");
    await supabase.auth.signInAnonymously();
    await refreshAccount();
    await navigate({ to: "/app", replace: true });
  }, [queryClient, navigate, applyTheme, refreshAccount]);

  return (
    <AuthContext.Provider
      value={{
        user,
        displayName,
        loading,
        preferences,
        entitlement,
        refreshAccount,
        applyTheme,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}