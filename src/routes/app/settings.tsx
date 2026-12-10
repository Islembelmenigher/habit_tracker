import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Crown, Lock, Palette, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/app/settings")({
  head: () => ({
    meta: [
      { title: "Customization & Settings — ASCEND" },
      { name: "description", content: "Customize themes, accent colors, dashboard widgets, and profile settings." },
      { property: "og:title", content: "Customization & Settings — ASCEND" },
      { property: "og:description", content: "Customize themes, accent colors, dashboard widgets, and profile settings." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

const THEMES = [
  { id: "alpine", label: "Alpine Light", proOnly: false },
  { id: "slate", label: "Cool Slate", proOnly: false },
  { id: "obsidian", label: "Obsidian Focus", proOnly: true },
  { id: "sandstone", label: "Warm Sandstone", proOnly: true },
] as const;

const ACCENTS = [
  { id: "cobalt", label: "Electric Violet", proOnly: false },
  { id: "emerald", label: "Emerald", proOnly: true },
  { id: "amber", label: "Amber", proOnly: true },
  { id: "crimson", label: "Crimson", proOnly: true },
  { id: "teal", label: "Teal", proOnly: true },
] as const;

const WIDGET_OPTIONS = [
  { id: "score", label: "Productivity Score" },
  { id: "habits", label: "Today's Habits" },
  { id: "tasks", label: "Daily Planner & Tasks" },
  { id: "goals", label: "Active Goals" },
  { id: "routines", label: "Routines & Achievements" },
] as const;

function SettingsPage() {
  const { user, displayName, preferences, entitlement, refreshAccount, applyTheme } = useAuth();
  const [name, setName] = useState(displayName);
  const [theme, setTheme] = useState(preferences.theme);
  const [accent, setAccent] = useState(preferences.accent_color);
  const [layout, setLayout] = useState(preferences.dashboard_layout);
  const [widgets, setWidgets] = useState<string[]>(preferences.visible_widgets);
  const [saving, setSaving] = useState(false);

  const selectTheme = (id: string, proOnly: boolean) => {
    if (proOnly && !entitlement.isPro) {
      toast.info("Premium themes are included in ASCEND Pro.");
      return;
    }
    setTheme(id);
    applyTheme(id, accent);
  };

  const selectAccent = (id: string, proOnly: boolean) => {
    if (proOnly && !entitlement.isPro) {
      toast.info("Custom accent colors are included in ASCEND Pro.");
      return;
    }
    setAccent(id);
    applyTheme(theme, id);
  };

  const toggleWidget = (id: string) => {
    setWidgets((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((w) => w !== id) : prev) : [...prev, id],
    );
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      const [{ error: pErr }, { error: prefErr }] = await Promise.all([
        supabase
          .from("profiles")
          .update({ display_name: name.trim() || "Member", updated_at: new Date().toISOString() })
          .eq("id", user.id),
        supabase.from("user_preferences").upsert({
          user_id: user.id,
          theme,
          accent_color: accent,
          dashboard_layout: layout,
          visible_widgets: widgets,
          updated_at: new Date().toISOString(),
        }),
      ]);
      if (pErr) throw pErr;
      if (prefErr) throw prefErr;
      await refreshAccount();
      toast.success("Preferences saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Customization & Profile</h1>
          <p className="text-sm text-muted-foreground">
            Tailor themes, accent colors, dashboard layout, and widgets.
          </p>
        </div>
        <Button type="submit" disabled={saving}>
          <Save className="mr-1.5 h-4 w-4" /> {saving ? "Saving..." : "Save Changes"}
        </Button>
      </div>

      <Card className="surface-card rounded-2xl">
        <CardHeader>
          <CardTitle className="text-base">Account Profile</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="display-name">Display name</Label>
            <Input id="display-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Subscription</Label>
            <div className="flex h-10 items-center justify-between rounded-md border border-border px-3 text-sm">
              <span>{entitlement.isPro ? "ASCEND Pro Active" : "Free Plan (0 PLN)"}</span>
              <Link to="/pricing" className="text-xs font-medium text-primary hover:underline">
                Manage
              </Link>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="surface-card rounded-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Palette className="h-4 w-4 text-primary" /> Themes & Accent Colors
          </CardTitle>
          <CardDescription>Standard themes are free; premium themes & custom accents require Pro.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label>Theme</Label>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => selectTheme(t.id, t.proOnly)}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-sm font-medium ${
                    theme === t.id ? "border-primary bg-accent" : "border-border hover:bg-surface-subtle"
                  }`}
                >
                  <span>{t.label}</span>
                  {t.proOnly && !entitlement.isPro && <Lock className="h-3.5 w-3.5 text-muted-foreground" />}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Accent Color</Label>
            <div className="flex flex-wrap gap-2">
              {ACCENTS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => selectAccent(a.id, a.proOnly)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm ${
                    accent === a.id ? "border-primary bg-accent font-medium" : "border-border"
                  }`}
                >
                  {a.label}
                  {a.proOnly && !entitlement.isPro && <Lock className="h-3 w-3 text-muted-foreground" />}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Dashboard Layout</Label>
            <div className="flex gap-2">
              {(["balanced", "compact"] as const).map((l) => (
                <Button
                  key={l}
                  type="button"
                  size="sm"
                  variant={layout === l ? "default" : "outline"}
                  onClick={() => setLayout(l)}
                >
                  {l === "balanced" ? "Balanced" : "Compact"}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Visible Dashboard Widgets</Label>
            <div className="grid gap-2 sm:grid-cols-2">
              {WIDGET_OPTIONS.map((w) => (
                <label key={w.id} className="flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-2 text-sm">
                  <Checkbox checked={widgets.includes(w.id)} onCheckedChange={() => toggleWidget(w.id)} />
                  <span>{w.label}</span>
                </label>
              ))}
            </div>
          </div>

          {!entitlement.isPro && (
            <div className="flex items-center justify-between rounded-lg bg-surface-subtle p-3 text-xs">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <Crown className="h-3.5 w-3.5 text-primary" /> Unlock all premium themes and custom accents with Pro.
              </span>
              <Badge variant="outline">
                <Link to="/pricing">Upgrade</Link>
              </Badge>
            </div>
          )}
        </CardContent>
      </Card>
    </form>
  );
}