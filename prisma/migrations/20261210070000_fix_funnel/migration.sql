-- 2026-12-10: the 12-08 funnel(integer, text) overload made funnel(1, 'source') ambiguous next to the 3-arg version.
DROP FUNCTION IF EXISTS public.funnel(integer, text);

-- 2026-12-10: an empty window still yields a TOTAL row with n = 0; NULLIF avoids division by zero.
CREATE OR REPLACE FUNCTION public.funnel(
  days integer DEFAULT 30,
  by text DEFAULT 'day',
  exclude text DEFAULT current_setting('funnel.exclude_emails', true)
)
  RETURNS TABLE("group" text, signups integer,
                chatted integer, chatted_pct integer,
                engaged integer, engaged_pct integer,
                out_of_free integer, out_of_free_pct integer,
                returned integer, returned_pct integer,
                paid integer, paid_pct integer)
  LANGUAGE plpgsql
  STABLE
AS $function$
BEGIN
  IF by NOT IN ('day', 'week', 'month', 'provider', 'source') THEN
    RAISE EXCEPTION 'funnel: by must be one of day, week, month, provider, source (got %)', by;
  END IF;

  RETURN QUERY
  WITH tracking AS (
    -- Source columns may not exist yet; users created before they shipped are not "direct".
    SELECT min(finished_at) AS started_at FROM _prisma_migrations
    WHERE migration_name LIKE '%signup_source%'
  ),
  activity AS (
    SELECT c.user_id, count(*) AS msgs, count(DISTINCT m.created_at::date) AS active_days
    FROM messages m JOIN conversations c ON c.id = m.conversation_id
    WHERE m.role = 'user'
    GROUP BY c.user_id
  ),
  cohort AS (
    SELECT u.created_at AS signed_up_at,
           CASE WHEN EXISTS (SELECT 1 FROM accounts a WHERE a.user_id = u.id AND a.provider_id = 'google')
                THEN 'google' ELSE 'email' END AS provider,
           CASE WHEN t.started_at IS NULL OR u.created_at < t.started_at THEN 'before tracking'
                ELSE COALESCE(NULLIF(to_jsonb(u)->>'utm_source', ''), to_jsonb(u)->>'referrer', 'direct')
           END AS source,
           COALESCE(a.msgs, 0) AS msgs,
           COALESCE(a.active_days, 0) AS active_days,
           u.subscription = 'free' AND u.free_messages = 0 AS is_out_of_free,
           u.subscription <> 'free' AS is_paid
    FROM users u
    CROSS JOIN tracking t
    LEFT JOIN activity a ON a.user_id = u.id
    WHERE u.created_at >= now() - make_interval(days => funnel.days)
      AND u.email !~* '(\+test|^test@|example\.(com|org)|mailinator|yopmail)'
      AND (NULLIF(funnel.exclude, '') IS NULL OR u.email !~* funnel.exclude)
  ),
  grouped AS (
    SELECT CASE funnel.by
             WHEN 'day' THEN to_char(c.signed_up_at, 'YYYY-MM-DD')
             WHEN 'week' THEN to_char(date_trunc('week', c.signed_up_at), 'IYYY-"W"IW')
             WHEN 'month' THEN to_char(c.signed_up_at, 'YYYY-MM')
             WHEN 'provider' THEN c.provider
             ELSE c.source
           END AS grp,
           c.*
    FROM cohort c
  ),
  counted AS (
    SELECT g.grp,
           count(*)::integer AS n,
           (count(*) FILTER (WHERE g.msgs >= 1))::integer AS n_chatted,
           (count(*) FILTER (WHERE g.msgs >= 3))::integer AS n_engaged,
           (count(*) FILTER (WHERE g.is_out_of_free))::integer AS n_out,
           (count(*) FILTER (WHERE g.active_days >= 2))::integer AS n_returned,
           (count(*) FILTER (WHERE g.is_paid))::integer AS n_paid
    FROM grouped g
    GROUP BY ROLLUP (g.grp)
  )
  SELECT COALESCE(k.grp, 'TOTAL'), k.n,
         k.n_chatted, round(100.0 * k.n_chatted / NULLIF(k.n, 0))::integer,
         k.n_engaged, round(100.0 * k.n_engaged / NULLIF(k.n, 0))::integer,
         k.n_out, round(100.0 * k.n_out / NULLIF(k.n, 0))::integer,
         k.n_returned, round(100.0 * k.n_returned / NULLIF(k.n, 0))::integer,
         k.n_paid, round(100.0 * k.n_paid / NULLIF(k.n, 0))::integer
  FROM counted k
  ORDER BY k.grp IS NULL,
           CASE WHEN funnel.by IN ('day', 'week', 'month') THEN k.grp END DESC,
           k.n DESC,
           k.grp;
END;
$function$;
