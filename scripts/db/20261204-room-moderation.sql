-- Upgrade an existing Belly Buddy database, not a new or unrelated database.
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $migration$
DECLARE
    delete_rule "char";
BEGIN
    SELECT confdeltype INTO delete_rule
    FROM pg_catalog.pg_constraint
    WHERE conrelid = 'public."group"'::regclass
      AND confrelid = 'public.restaurant'::regclass
      AND conname = 'group_restaurant_id_restaurant_res_id_fk'
      AND contype = 'f'
      AND conkey = ARRAY[
        (SELECT attnum FROM pg_catalog.pg_attribute
         WHERE attrelid = 'public."group"'::regclass AND attname = 'restaurant_id')
      ]
      AND confkey = ARRAY[
        (SELECT attnum FROM pg_catalog.pg_attribute
         WHERE attrelid = 'public.restaurant'::regclass AND attname = 'res_id')
      ];

    IF delete_rule = 'c' THEN
        ALTER TABLE public."group"
            DROP CONSTRAINT group_restaurant_id_restaurant_res_id_fk,
            ADD CONSTRAINT group_restaurant_id_restaurant_res_id_fk
                FOREIGN KEY (restaurant_id) REFERENCES public.restaurant(res_id)
                ON DELETE RESTRICT;
    ELSIF delete_rule IS DISTINCT FROM 'r' THEN
        RAISE EXCEPTION 'Unexpected restaurant foreign key. Check the target Belly Buddy schema before proceeding.';
    END IF;
END
$migration$;

CREATE TABLE IF NOT EXISTS public.room_report (
    report_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id uuid NOT NULL,
    room_name text NOT NULL,
    reporter_id text CONSTRAINT room_report_reporter_id_user_id_fk
        REFERENCES public."user"(id) ON DELETE SET NULL,
    reason text NOT NULL,
    created_at timestamp NOT NULL DEFAULT now(),
    resolved_at timestamp,
    CONSTRAINT room_report_room_reporter_key UNIQUE (room_id, reporter_id)
);

CREATE INDEX IF NOT EXISTS room_report_status_idx
    ON public.room_report (resolved_at, created_at);

COMMIT;
