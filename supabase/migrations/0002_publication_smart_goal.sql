ALTER TABLE public.publications ADD COLUMN goal_id uuid REFERENCES public.goals(id) ON DELETE SET NULL;
CREATE INDEX publications_goal_id_idx ON public.publications(goal_id);
UPDATE public.publications p SET goal_id = g.id FROM public.goals g
 WHERE g.user_id = p.user_id AND g.tipo = 'smart' AND g.inicio IS NOT NULL AND g.fim IS NOT NULL
   AND p.publicado_em BETWEEN g.inicio AND g.fim AND p.goal_id IS NULL;