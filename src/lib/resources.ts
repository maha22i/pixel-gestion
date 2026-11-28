import "server-only";
import { desc, eq, isNull, or } from "drizzle-orm";
import { db, schema } from "@/db";

export type Resource = typeof schema.userResources.$inferSelect;

/** Adresse web sûre : http(s) uniquement, « https:// » ajouté si absent. Null si invalide. */
export function safeUrl(raw: string) {
  const v = raw.trim();
  if (!v) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withScheme);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Liens et infos visibles par une personne : les siens, puis ceux de toute l'équipe ; épinglés d'abord. */
export async function resourcesFor(userId: number) {
  const rows = await db.select().from(schema.userResources)
    .where(or(eq(schema.userResources.userId, userId), isNull(schema.userResources.userId)))
    .orderBy(desc(schema.userResources.pinned), desc(schema.userResources.updatedAt));
  return { mine: rows.filter((r) => r.userId === userId), team: rows.filter((r) => r.userId === null) };
}

export const domainOf = (url: string | null) => {
  if (!url) return "";
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
};
