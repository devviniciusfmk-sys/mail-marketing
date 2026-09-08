-- mail-marketing — initial migration (H1 GATE data contract)
-- Enums are TEXT + CHECK per contract §0 (not native PG enum types).
-- gen_random_uuid() is built into PostgreSQL 13+ (postgres:16 image ships it).

-- ─── users ───────────────────────────────────────────────────────────────────
CREATE TABLE "users" (
    "id"            UUID NOT NULL DEFAULT gen_random_uuid(),
    "email"         TEXT NOT NULL,
    "name"          TEXT,
    "password_hash" TEXT NOT NULL,
    "role"          TEXT NOT NULL DEFAULT 'admin',
    "is_active"     BOOLEAN NOT NULL DEFAULT true,
    "last_login_at" TIMESTAMPTZ(6),
    "created_at"    TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "updated_at"    TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT "users_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "users_role_check" CHECK ("role" IN ('admin'))
);
CREATE UNIQUE INDEX "users_email_key" ON "users" ("email");

-- ─── contacts ────────────────────────────────────────────────────────────────
CREATE TABLE "contacts" (
    "id"                UUID NOT NULL DEFAULT gen_random_uuid(),
    "email"             TEXT NOT NULL,
    "name"              TEXT,
    "status"            TEXT NOT NULL DEFAULT 'enabled',
    "attributes"        JSONB NOT NULL DEFAULT '{}',
    "unsubscribe_token" TEXT NOT NULL,
    "tracking_token"    TEXT NOT NULL,
    "created_at"        TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "updated_at"        TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT "contacts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "contacts_status_check" CHECK ("status" IN ('enabled','unconfirmed','unsubscribed','bounced'))
);
CREATE UNIQUE INDEX "contacts_email_key" ON "contacts" ("email");
CREATE UNIQUE INDEX "contacts_unsubscribe_token_key" ON "contacts" ("unsubscribe_token");
CREATE UNIQUE INDEX "contacts_tracking_token_key" ON "contacts" ("tracking_token");

-- ─── lists ───────────────────────────────────────────────────────────────────
CREATE TABLE "lists" (
    "id"          UUID NOT NULL DEFAULT gen_random_uuid(),
    "name"        TEXT NOT NULL,
    "description" TEXT,
    "type"        TEXT NOT NULL DEFAULT 'private',
    "opt_in"      TEXT NOT NULL DEFAULT 'single',
    "tags"        TEXT[] NOT NULL DEFAULT '{}',
    "created_at"  TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "updated_at"  TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT "lists_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "lists_type_check" CHECK ("type" IN ('public','private')),
    CONSTRAINT "lists_opt_in_check" CHECK ("opt_in" IN ('single','double'))
);

-- ─── templates ───────────────────────────────────────────────────────────────
CREATE TABLE "templates" (
    "id"         UUID NOT NULL DEFAULT gen_random_uuid(),
    "name"       TEXT NOT NULL,
    "type"       TEXT NOT NULL DEFAULT 'campaign',
    "subject"    TEXT,
    "body_html"  TEXT NOT NULL,
    "body_text"  TEXT,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT "templates_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "templates_type_check" CHECK ("type" IN ('campaign','transactional'))
);

-- ─── smtp_settings ───────────────────────────────────────────────────────────
CREATE TABLE "smtp_settings" (
    "id"              UUID NOT NULL DEFAULT gen_random_uuid(),
    "host"            TEXT NOT NULL,
    "port"            INTEGER NOT NULL DEFAULT 587,
    "username"        TEXT,
    "password"        TEXT,
    "security"        TEXT NOT NULL DEFAULT 'starttls',
    "from_name"       TEXT,
    "from_email"      TEXT NOT NULL,
    "max_connections" INTEGER NOT NULL DEFAULT 2,
    "rate_per_minute" INTEGER NOT NULL DEFAULT 60,
    "is_active"       BOOLEAN NOT NULL DEFAULT true,
    "created_at"      TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "updated_at"      TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT "smtp_settings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "smtp_settings_security_check" CHECK ("security" IN ('none','starttls','ssl'))
);

-- ─── list_members ────────────────────────────────────────────────────────────
CREATE TABLE "list_members" (
    "id"              UUID NOT NULL DEFAULT gen_random_uuid(),
    "contact_id"      UUID NOT NULL,
    "list_id"         UUID NOT NULL,
    "status"          TEXT NOT NULL DEFAULT 'confirmed',
    "subscribed_at"   TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "unsubscribed_at" TIMESTAMPTZ(6),
    "created_at"      TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "updated_at"      TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT "list_members_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "list_members_status_check" CHECK ("status" IN ('unconfirmed','confirmed','unsubscribed')),
    CONSTRAINT "list_members_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "contacts" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "list_members_list_id_fkey" FOREIGN KEY ("list_id") REFERENCES "lists" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "list_members_contact_id_list_id_key" ON "list_members" ("contact_id", "list_id");
CREATE INDEX "list_members_list_id_idx" ON "list_members" ("list_id");

-- ─── campaigns ───────────────────────────────────────────────────────────────
CREATE TABLE "campaigns" (
    "id"           UUID NOT NULL DEFAULT gen_random_uuid(),
    "name"         TEXT NOT NULL,
    "subject"      TEXT NOT NULL,
    "from_name"    TEXT,
    "from_email"   TEXT,
    "template_id"  UUID,
    "body_html"    TEXT NOT NULL,
    "body_text"    TEXT,
    "content_type" TEXT NOT NULL DEFAULT 'html',
    "status"       TEXT NOT NULL DEFAULT 'draft',
    "scheduled_at" TIMESTAMPTZ(6),
    "started_at"   TIMESTAMPTZ(6),
    "finished_at"  TIMESTAMPTZ(6),
    "track_opens"  BOOLEAN NOT NULL DEFAULT true,
    "track_clicks" BOOLEAN NOT NULL DEFAULT true,
    "sent_count"   INTEGER NOT NULL DEFAULT 0,
    "fail_count"   INTEGER NOT NULL DEFAULT 0,
    "created_at"   TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "updated_at"   TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "campaigns_content_type_check" CHECK ("content_type" IN ('html','markdown','plain')),
    CONSTRAINT "campaigns_status_check" CHECK ("status" IN ('draft','scheduled','sending','sent','paused','failed')),
    CONSTRAINT "campaigns_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "templates" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "campaigns_status_idx" ON "campaigns" ("status");

-- ─── campaign_lists ──────────────────────────────────────────────────────────
CREATE TABLE "campaign_lists" (
    "id"          UUID NOT NULL DEFAULT gen_random_uuid(),
    "campaign_id" UUID NOT NULL,
    "list_id"     UUID NOT NULL,
    "created_at"  TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "updated_at"  TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT "campaign_lists_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "campaign_lists_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "campaign_lists_list_id_fkey" FOREIGN KEY ("list_id") REFERENCES "lists" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "campaign_lists_campaign_id_list_id_key" ON "campaign_lists" ("campaign_id", "list_id");
CREATE INDEX "campaign_lists_list_id_idx" ON "campaign_lists" ("list_id");

-- ─── campaign_sends ──────────────────────────────────────────────────────────
CREATE TABLE "campaign_sends" (
    "id"              UUID NOT NULL DEFAULT gen_random_uuid(),
    "campaign_id"     UUID NOT NULL,
    "contact_id"      UUID NOT NULL,
    "email"           TEXT NOT NULL,
    "status"          TEXT NOT NULL DEFAULT 'queued',
    "send_token"      TEXT NOT NULL,
    "attempts"        INTEGER NOT NULL DEFAULT 0,
    "max_attempts"    INTEGER NOT NULL DEFAULT 3,
    "last_error"      TEXT,
    "next_attempt_at" TIMESTAMPTZ(6) DEFAULT now(),
    "sent_at"         TIMESTAMPTZ(6),
    "skipped_reason"  TEXT,
    "created_at"      TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "updated_at"      TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT "campaign_sends_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "campaign_sends_status_check" CHECK ("status" IN ('queued','sending','sent','failed','skipped')),
    CONSTRAINT "campaign_sends_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "campaign_sends_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "contacts" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "campaign_sends_send_token_key" ON "campaign_sends" ("send_token");
CREATE UNIQUE INDEX "campaign_sends_campaign_id_contact_id_key" ON "campaign_sends" ("campaign_id", "contact_id");
CREATE INDEX "campaign_sends_status_next_attempt_at_idx" ON "campaign_sends" ("status", "next_attempt_at");
CREATE INDEX "campaign_sends_contact_id_idx" ON "campaign_sends" ("contact_id");

-- ─── events ──────────────────────────────────────────────────────────────────
CREATE TABLE "events" (
    "id"               UUID NOT NULL DEFAULT gen_random_uuid(),
    "campaign_send_id" UUID NOT NULL,
    "campaign_id"      UUID NOT NULL,
    "contact_id"       UUID NOT NULL,
    "type"             TEXT NOT NULL,
    "url"              TEXT,
    "user_agent"       TEXT,
    "ip"               TEXT,
    "occurred_at"      TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "created_at"       TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT "events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "events_type_check" CHECK ("type" IN ('open','click')),
    CONSTRAINT "events_campaign_send_id_fkey" FOREIGN KEY ("campaign_send_id") REFERENCES "campaign_sends" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "events_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "events_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "contacts" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "events_campaign_id_type_idx" ON "events" ("campaign_id", "type");
CREATE INDEX "events_campaign_send_id_idx" ON "events" ("campaign_send_id");

-- ─── unsubscribes ────────────────────────────────────────────────────────────
CREATE TABLE "unsubscribes" (
    "id"              UUID NOT NULL DEFAULT gen_random_uuid(),
    "contact_id"      UUID NOT NULL,
    "campaign_id"     UUID,
    "list_id"         UUID,
    "scope"           TEXT NOT NULL DEFAULT 'global',
    "reason"          TEXT,
    "unsubscribed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "created_at"      TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "updated_at"      TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT "unsubscribes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "unsubscribes_scope_check" CHECK ("scope" IN ('global','list')),
    CONSTRAINT "unsubscribes_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "contacts" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "unsubscribes_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "unsubscribes_list_id_fkey" FOREIGN KEY ("list_id") REFERENCES "lists" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "unsubscribes_contact_id_idx" ON "unsubscribes" ("contact_id");
