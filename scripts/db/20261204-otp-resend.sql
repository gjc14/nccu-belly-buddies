-- Keep only the latest verification record for each email sign-in identifier.
BEGIN;
SET LOCAL lock_timeout = '5s';

-- Keep new verification records out until the uniqueness rule is in place.
LOCK TABLE public.verification IN SHARE ROW EXCLUSIVE MODE;

WITH ordered_codes AS (
    SELECT id, row_number() OVER (
        PARTITION BY identifier
        ORDER BY created_at DESC NULLS LAST, expires_at DESC, id DESC
    ) AS position
    FROM public.verification
    WHERE identifier LIKE 'sign-in-otp-%'
)
DELETE FROM public.verification AS old_code
USING ordered_codes
WHERE old_code.id = ordered_codes.id AND ordered_codes.position > 1;

CREATE UNIQUE INDEX IF NOT EXISTS verification_sign_in_otp_identifier_uidx
    ON public.verification (identifier)
    WHERE identifier LIKE 'sign-in-otp-%';

COMMIT;
