-- Liens et informations que l'administrateur met à disposition d'une personne (ou de toute l'équipe).
CREATE TABLE IF NOT EXISTS "user_resources" (
  "id" serial PRIMARY KEY,
  "user_id" integer REFERENCES "users"("id") ON DELETE CASCADE,
  "kind" text NOT NULL DEFAULT 'lien',
  "title" text NOT NULL,
  "url" text,
  "body" text,
  "pinned" boolean NOT NULL DEFAULT false,
  "created_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "user_resources_user_idx" ON "user_resources" ("user_id");
