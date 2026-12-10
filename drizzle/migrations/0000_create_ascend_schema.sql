-- Roles enum and user_roles table
CREATE TYPE public.app_role AS ENUM ('admin', 'moderator', 'user');

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own roles"
ON public.user_roles FOR SELECT TO authenticated
USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

REVOKE EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) TO authenticated, service_role;

-- Profiles
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT,
  timezone TEXT NOT NULL DEFAULT 'Europe/Warsaw',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own profile"
ON public.profiles FOR SELECT TO authenticated
USING (auth.uid() = id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users can update own profile"
ON public.profiles FOR UPDATE TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can insert own profile"
ON public.profiles FOR INSERT TO authenticated
WITH CHECK (auth.uid() = id);

-- Configurable subscription plans (PLN pricing)
CREATE TABLE public.subscription_plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  billing_period TEXT NOT NULL CHECK (billing_period IN ('free', 'monthly', 'yearly')),
  price_pln NUMERIC(10,2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'PLN',
  max_active_habits INTEGER,
  max_active_goals INTEGER,
  features JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.subscription_plans TO anon, authenticated;
GRANT UPDATE ON public.subscription_plans TO authenticated;
GRANT ALL ON public.subscription_plans TO service_role;
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active plans"
ON public.subscription_plans FOR SELECT TO anon, authenticated
USING (true);

CREATE POLICY "Admins can update subscription plans"
ON public.subscription_plans FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

INSERT INTO public.subscription_plans (id, name, billing_period, price_pln, currency, max_active_habits, max_active_goals, features, sort_order) VALUES
('free', 'Free', 'free', 0.00, 'PLN', 5, 3, '["Up to 5 active habits","Up to 3 active goals","Daily planner & tasks","Basic streak tracking","7-day weekly statistics","Standard themes & routines"]'::jsonb, 1),
('pro_monthly', 'ASCEND Pro Monthly', 'monthly', 24.99, 'PLN', NULL, NULL, '["Unlimited habits, goals, tasks & routines","Full 7d / 30d / 90d / 1y analytics & heatmaps","Best weekdays, peak hours & score breakdowns","Custom themes, accent colors & layouts","CSV exports & printable PDF reports","Custom challenges & planning templates"]'::jsonb, 2),
('pro_yearly', 'ASCEND Pro Yearly', 'yearly', 149.99, 'PLN', NULL, NULL, '["All ASCEND Pro features included","Save 50% compared to monthly billing","Unlimited historical performance tracking","Priority data exports & monthly reports","Unlimited milestones & custom routines"]'::jsonb, 3);

-- Subscription entitlements
CREATE TABLE public.subscription_entitlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE,
  plan_id TEXT NOT NULL REFERENCES public.subscription_plans(id) DEFAULT 'free',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'cancelled', 'grace_period')),
  provider TEXT NOT NULL DEFAULT 'system' CHECK (provider IN ('system', 'revenuecat_apple', 'revenuecat_google', 'web')),
  external_customer_id TEXT,
  external_subscription_id TEXT,
  current_period_start TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.subscription_entitlements TO authenticated;
GRANT ALL ON public.subscription_entitlements TO service_role;
ALTER TABLE public.subscription_entitlements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own entitlement"
ON public.subscription_entitlements FOR SELECT TO authenticated
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

-- Helper function to check active Pro entitlement
CREATE OR REPLACE FUNCTION public.is_pro_user(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.subscription_entitlements
    WHERE user_id = _user_id
      AND plan_id IN ('pro_monthly', 'pro_yearly')
      AND status IN ('active', 'grace_period')
      AND (current_period_end IS NULL OR current_period_end > now())
  )
$$;

REVOKE EXECUTE ON FUNCTION public.is_pro_user(UUID) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_pro_user(UUID) TO authenticated, service_role;

-- User preferences
CREATE TABLE public.user_preferences (
  user_id UUID PRIMARY KEY,
  theme TEXT NOT NULL DEFAULT 'alpine',
  accent_color TEXT NOT NULL DEFAULT 'cobalt',
  dashboard_layout TEXT NOT NULL DEFAULT 'balanced',
  visible_widgets JSONB NOT NULL DEFAULT '["score","habits","tasks","goals","routines"]'::jsonb,
  week_starts_on INTEGER NOT NULL DEFAULT 1,
  reminder_time TEXT NOT NULL DEFAULT '08:00',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.user_preferences TO authenticated;
GRANT ALL ON public.user_preferences TO service_role;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own preferences"
ON public.user_preferences FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Task categories
CREATE TABLE public.task_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT 'cobalt',
  icon TEXT NOT NULL DEFAULT 'folder',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.task_categories TO authenticated;
GRANT ALL ON public.task_categories TO service_role;
ALTER TABLE public.task_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own categories"
ON public.task_categories FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Habits
CREATE TABLE public.habits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category_id UUID REFERENCES public.task_categories(id) ON DELETE SET NULL,
  icon TEXT NOT NULL DEFAULT 'check-circle',
  color TEXT NOT NULL DEFAULT 'cobalt',
  frequency TEXT NOT NULL DEFAULT 'daily' CHECK (frequency IN ('daily', 'weekdays', 'weekends', 'custom')),
  target_days INTEGER[] NOT NULL DEFAULT '{1,2,3,4,5,6,7}',
  reminder_time TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.habits TO authenticated;
GRANT ALL ON public.habits TO service_role;
ALTER TABLE public.habits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own habits"
ON public.habits FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Enforce Free plan limit: max 5 active habits
CREATE OR REPLACE FUNCTION public.enforce_habit_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  active_count INTEGER;
  plan_limit INTEGER;
BEGIN
  IF NEW.is_active = false THEN
    RETURN NEW;
  END IF;

  IF public.is_pro_user(NEW.user_id) THEN
    RETURN NEW;
  END IF;

  SELECT max_active_habits INTO plan_limit FROM public.subscription_plans WHERE id = 'free';
  plan_limit := COALESCE(plan_limit, 5);

  SELECT count(*) INTO active_count
  FROM public.habits
  WHERE user_id = NEW.user_id
    AND is_active = true
    AND (TG_OP = 'INSERT' OR id <> NEW.id);

  IF active_count >= plan_limit THEN
    RAISE EXCEPTION 'FREE_HABIT_LIMIT: Free plan allows up to % active habits. Upgrade to ASCEND Pro for unlimited habits.', plan_limit;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_enforce_habit_limit
BEFORE INSERT OR UPDATE OF is_active ON public.habits
FOR EACH ROW EXECUTE FUNCTION public.enforce_habit_limit();

-- Habit logs
CREATE TABLE public.habit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  habit_id UUID NOT NULL REFERENCES public.habits(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  log_date DATE NOT NULL,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_hour INTEGER NOT NULL DEFAULT EXTRACT(HOUR FROM now())::INTEGER,
  note TEXT NOT NULL DEFAULT '',
  UNIQUE (habit_id, log_date)
);
CREATE INDEX idx_habit_logs_user_date ON public.habit_logs (user_id, log_date);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.habit_logs TO authenticated;
GRANT ALL ON public.habit_logs TO service_role;
ALTER TABLE public.habit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own habit logs"
ON public.habit_logs FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Tasks
CREATE TABLE public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  category_id UUID REFERENCES public.task_categories(id) ON DELETE SET NULL,
  due_date DATE,
  scheduled_start TEXT,
  scheduled_end TEXT,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  recurrence TEXT NOT NULL DEFAULT 'none' CHECK (recurrence IN ('none', 'daily', 'weekly', 'monthly')),
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'completed')),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_tasks_user_due ON public.tasks (user_id, due_date);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tasks TO authenticated;
GRANT ALL ON public.tasks TO service_role;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own tasks"
ON public.tasks FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Goals
CREATE TABLE public.goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category_id UUID REFERENCES public.task_categories(id) ON DELETE SET NULL,
  target_date DATE,
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.goals TO authenticated;
GRANT ALL ON public.goals TO service_role;
ALTER TABLE public.goals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own goals"
ON public.goals FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Enforce Free plan limit: max 3 active goals
CREATE OR REPLACE FUNCTION public.enforce_goal_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  active_count INTEGER;
  plan_limit INTEGER;
BEGIN
  IF NEW.status <> 'active' THEN
    RETURN NEW;
  END IF;

  IF public.is_pro_user(NEW.user_id) THEN
    RETURN NEW;
  END IF;

  SELECT max_active_goals INTO plan_limit FROM public.subscription_plans WHERE id = 'free';
  plan_limit := COALESCE(plan_limit, 3);

  SELECT count(*) INTO active_count
  FROM public.goals
  WHERE user_id = NEW.user_id
    AND status = 'active'
    AND (TG_OP = 'INSERT' OR id <> NEW.id);

  IF active_count >= plan_limit THEN
    RAISE EXCEPTION 'FREE_GOAL_LIMIT: Free plan allows up to % active goals. Upgrade to ASCEND Pro for unlimited goals.', plan_limit;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_enforce_goal_limit
BEFORE INSERT OR UPDATE OF status ON public.goals
FOR EACH ROW EXECUTE FUNCTION public.enforce_goal_limit();

-- Goal milestones
CREATE TABLE public.goal_milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  is_completed BOOLEAN NOT NULL DEFAULT false,
  completed_at TIMESTAMPTZ,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.goal_milestones TO authenticated;
GRANT ALL ON public.goal_milestones TO service_role;
ALTER TABLE public.goal_milestones ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own milestones"
ON public.goal_milestones FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Routines
CREATE TABLE public.routines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  time_of_day TEXT NOT NULL DEFAULT 'morning' CHECK (time_of_day IN ('morning', 'afternoon', 'evening', 'custom')),
  scheduled_time TEXT NOT NULL DEFAULT '07:00',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.routines TO authenticated;
GRANT ALL ON public.routines TO service_role;
ALTER TABLE public.routines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own routines"
ON public.routines FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Routine items
CREATE TABLE public.routine_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  routine_id UUID NOT NULL REFERENCES public.routines(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 10,
  sort_order INTEGER NOT NULL DEFAULT 0,
  completed_today_date DATE
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.routine_items TO authenticated;
GRANT ALL ON public.routine_items TO service_role;
ALTER TABLE public.routine_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own routine items"
ON public.routine_items FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Achievements catalog
CREATE TABLE public.achievements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'award',
  xp_reward INTEGER NOT NULL DEFAULT 50,
  criteria_type TEXT NOT NULL,
  criteria_value INTEGER NOT NULL
);
GRANT SELECT ON public.achievements TO anon, authenticated;
GRANT ALL ON public.achievements TO service_role;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read achievements"
ON public.achievements FOR SELECT TO anon, authenticated
USING (true);

INSERT INTO public.achievements (id, title, description, icon, xp_reward, criteria_type, criteria_value) VALUES
('first_habit', 'First Step', 'Log your very first habit completion.', 'flame', 50, 'habit_logs', 1),
('streak_7', '7-Day Momentum', 'Maintain a 7-day habit streak.', 'zap', 150, 'streak', 7),
('streak_30', 'Unbreakable Month', 'Reach a 30-day habit streak.', 'trophy', 500, 'streak', 30),
('tasks_10', 'Execution Engine', 'Complete 10 scheduled tasks.', 'check-square', 100, 'tasks_completed', 10),
('tasks_50', 'Relentless Finisher', 'Complete 50 scheduled tasks.', 'award', 350, 'tasks_completed', 50),
('goal_1', 'Summit Reached', 'Complete your first goal.', 'target', 250, 'goals_completed', 1);

-- User achievements
CREATE TABLE public.user_achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  achievement_id TEXT NOT NULL REFERENCES public.achievements(id) ON DELETE CASCADE,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, achievement_id)
);
GRANT SELECT, INSERT ON public.user_achievements TO authenticated;
GRANT ALL ON public.user_achievements TO service_role;
ALTER TABLE public.user_achievements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own unlocked achievements"
ON public.user_achievements FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- XP transactions
CREATE TABLE public.xp_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  amount INTEGER NOT NULL,
  source_type TEXT NOT NULL,
  source_id UUID,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_xp_user ON public.xp_transactions (user_id, created_at DESC);
GRANT SELECT, INSERT ON public.xp_transactions TO authenticated;
GRANT ALL ON public.xp_transactions TO service_role;
ALTER TABLE public.xp_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own xp"
ON public.xp_transactions FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Notifications
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own notifications"
ON public.notifications FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Pro Custom Challenges
CREATE TABLE public.custom_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  target_days INTEGER NOT NULL DEFAULT 30 CHECK (target_days > 0 AND target_days <= 365),
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  habit_id UUID REFERENCES public.habits(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.custom_challenges TO authenticated;
GRANT ALL ON public.custom_challenges TO service_role;
ALTER TABLE public.custom_challenges ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own challenges"
ON public.custom_challenges FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Pro Planning Templates
CREATE TABLE public.planning_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  name TEXT NOT NULL,
  blocks JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.planning_templates TO authenticated;
GRANT ALL ON public.planning_templates TO service_role;
ALTER TABLE public.planning_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own templates"
ON public.planning_templates FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Auto-provision profile, preferences, free entitlement, and default role on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name', split_part(COALESCE(NEW.email, 'User'), '@', 1))
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.subscription_entitlements (user_id, plan_id, status, provider)
  VALUES (NEW.id, 'free', 'active', 'system')
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user')
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
