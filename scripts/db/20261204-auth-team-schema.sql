-- Add the organization/team fields required by the updated Better Auth adapter.
BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.session ADD COLUMN IF NOT EXISTS active_team_id text;
ALTER TABLE public.invitation ADD COLUMN IF NOT EXISTS created_at timestamp NOT NULL DEFAULT now();
ALTER TABLE public.team ADD COLUMN IF NOT EXISTS member_count integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.team_member (
    id text PRIMARY KEY,
    team_id text NOT NULL CONSTRAINT team_member_team_id_team_id_fk
        REFERENCES public.team(id) ON DELETE CASCADE,
    user_id text NOT NULL CONSTRAINT team_member_user_id_user_id_fk
        REFERENCES public."user"(id) ON DELETE CASCADE,
    membership_key text CONSTRAINT team_member_membership_key_unique UNIQUE,
    created_at timestamp
);

CREATE INDEX IF NOT EXISTS team_member_team_id_idx ON public.team_member (team_id);
CREATE INDEX IF NOT EXISTS team_member_user_id_idx ON public.team_member (user_id);

-- Keep valid legacy memberships; the updated adapter can also find records by team and user.
LOCK TABLE public.member, public.team_member IN SHARE ROW EXCLUSIVE MODE;

INSERT INTO public.team_member (id, team_id, user_id, created_at)
SELECT gen_random_uuid()::text, legacy.team_id, legacy.user_id, min(legacy.created_at)
FROM public.member AS legacy
JOIN public.team AS destination
  ON destination.id = legacy.team_id AND destination.organization_id = legacy.organization_id
WHERE NOT EXISTS (
    SELECT 1 FROM public.team_member AS current_member
    WHERE current_member.team_id = legacy.team_id AND current_member.user_id = legacy.user_id
)
GROUP BY legacy.team_id, legacy.user_id;

UPDATE public.team AS target
SET member_count = (
    SELECT count(*) FROM public.team_member AS current_member
    WHERE current_member.team_id = target.id
);

COMMIT;
