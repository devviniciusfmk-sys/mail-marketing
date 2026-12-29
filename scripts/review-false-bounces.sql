-- Read-only review. Lists bounced contacts whose latest send error is not a 5.1.x
-- status. A real recipient rejection (550 5.1.1 and the other recipient codes)
-- stays out of this list. This statement does not update, insert, or delete.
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
  AND (s.last_error IS NULL OR s.last_error !~ '(^|[^0-9.])5\.1\.[0-9]+');
