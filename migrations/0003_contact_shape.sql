-- Contact messages move to the contract shape the owner's Studio inbox reads:
-- id "msg_" + 16 lowercase hex, path, payload JSON (name/email/message),
-- created_at ISO. Old rows are converted in place.
CREATE TABLE IF NOT EXISTS shipsite_contact_messages_new (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT,
  created_at TEXT NOT NULL
);

INSERT INTO shipsite_contact_messages_new (id, path, payload, created_at)
SELECT
  'msg_' || lower(hex(randomblob(8))),
  '/contact/',
  json_object('email', COALESCE(email, ''), 'message', message),
  COALESCE(
    CASE WHEN typeof(created_at) = 'integer' THEN
      strftime('%Y-%m-%dT%H:%M:%fZ', created_at / 1000, 'unixepoch')
    ELSE created_at END,
    strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  )
FROM shipsite_contact_messages
WHERE id NOT LIKE 'msg\_%' ESCAPE '\';

DROP TABLE shipsite_contact_messages;
ALTER TABLE shipsite_contact_messages_new RENAME TO shipsite_contact_messages;
