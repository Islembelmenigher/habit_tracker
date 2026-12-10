REVOKE SELECT ON public.achievements FROM anon;

DROP POLICY IF EXISTS "Anyone can read achievements" ON public.achievements;

CREATE POLICY "Authenticated users can read achievements"
ON public.achievements
FOR SELECT
TO authenticated
USING (auth.uid() IS NOT NULL);