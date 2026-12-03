DROP POLICY IF EXISTS "ver perfis" ON public.profiles;
CREATE POLICY "ver perfis"
ON public.profiles
FOR SELECT
TO authenticated
USING (
  id = (SELECT auth.uid())
  OR (SELECT public.has_role((SELECT auth.uid()), 'gerente'::public.app_role))
);

DROP POLICY IF EXISTS "ver funcoes" ON public.user_roles;
CREATE POLICY "ver funcoes"
ON public.user_roles
FOR SELECT
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR (SELECT public.has_role((SELECT auth.uid()), 'gerente'::public.app_role))
);