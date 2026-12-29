-- Read-only review. Lists bounced contacts who were not refused as a
-- recipient address. A later empty send, such as a second campaign that
-- skipped the contact, must not hide an earlier 550 5.1.1. Recipient
-- statuses are only 5.1.1, 5.1.2, 5.1.3, 5.1.6 and 5.1.10, and only when
-- that status sits immediately after the reply code. This statement does
-- not update, insert, or delete.
SELECT c.id, c.email, s.last_error
FROM contacts c
JOIN LATERAL (
  SELECT last_error
  FROM campaign_sends
  WHERE contact_id = c.id
  ORDER BY updated_at DESC
  LIMIT 1
) s ON true
WHERE c.status = 'bounced'
  AND NOT EXISTS (
    SELECT 1
    FROM campaign_sends prior
    WHERE prior.contact_id = c.id
      AND prior.last_error ~ '(^|[^0-9])[0-9]{3}[ -]5\.1\.(10|1|2|3|6)([^0-9]|$)'
  )
  -- Keep other 5.1.x statuses out of this list, except sender errors 5.1.7 and 5.1.8.
  AND (s.last_error IS NULL OR s.last_error !~ '(^|[^0-9.])5\.1\.(?![78]([^0-9]|$))[0-9]+');
