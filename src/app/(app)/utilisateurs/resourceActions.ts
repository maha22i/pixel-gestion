"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { safeUrl } from "@/lib/resources";

/** Adresse de la fenêtre « Liens & infos » d'une personne ou de toute l'équipe. */
const back = (target: string, extra = "") => `/utilisateurs?ressources=${target}${extra}`;

export async function saveResource(fd: FormData) {
  const me = await requireAdmin();
  const target = String(fd.get("target") ?? "");
  const userId = target === "equipe" ? null : Number(target) || null;
  if (target !== "equipe" && !userId) redirect("/utilisateurs");
  const id = Number(fd.get("id")) || 0;
  const kind = fd.get("kind") === "info" ? "info" : "lien";
  const title = String(fd.get("title") ?? "").trim().slice(0, 160);
  const body = String(fd.get("body") ?? "").trim().slice(0, 4000) || null;
  const url = kind === "lien" ? safeUrl(String(fd.get("url") ?? "")) : null;
  if (!title) redirect(back(target, `&e=titre${id ? `&lien=${id}` : ""}`));
  if (kind === "lien" && !url) redirect(back(target, `&e=url${id ? `&lien=${id}` : ""}`));
  if (kind === "info" && !body) redirect(back(target, `&e=texte${id ? `&lien=${id}` : ""}`));
  const values = { userId, kind, title, url, body, pinned: fd.get("pinned") === "on", updatedAt: new Date() };
  if (id) await db.update(schema.userResources).set(values).where(eq(schema.userResources.id, id));
  else await db.insert(schema.userResources).values({ ...values, createdBy: me.id });
  revalidatePath("/mes-liens");
  revalidatePath("/ma-journee");
  revalidatePath("/", "layout");
  redirect(back(target, `&ok=${id ? "maj" : "ajout"}`));
}

export async function deleteResource(id: number, target: string) {
  await requireAdmin();
  await db.delete(schema.userResources).where(eq(schema.userResources.id, id));
  revalidatePath("/mes-liens");
  revalidatePath("/ma-journee");
  revalidatePath("/", "layout");
  redirect(back(target, "&ok=suppr"));
}

export async function togglePin(id: number, target: string) {
  await requireAdmin();
  const [r] = await db.select({ pinned: schema.userResources.pinned }).from(schema.userResources).where(eq(schema.userResources.id, id));
  if (r) await db.update(schema.userResources).set({ pinned: !r.pinned }).where(eq(schema.userResources.id, id));
  revalidatePath("/mes-liens");
  revalidatePath("/ma-journee");
  redirect(back(target));
}
