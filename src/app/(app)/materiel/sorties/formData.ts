import "server-only";
import { asc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { qtyAvailable } from "@/lib/equipmentSlips";

/** Données de la fenêtre « Nouveau bon » : équipe, projets et matériel avec la quantité disponible. */
export async function slipFormData(exceptSlip?: number) {
  const people = await db.select({ id: schema.users.id, name: schema.users.name, color: schema.users.color })
    .from(schema.users).where(eq(schema.users.active, true)).orderBy(asc(schema.users.name));
  const projects = ((await db.execute(sql`
    SELECT p.id, p.title, c.name AS client_name FROM projects p
    LEFT JOIN clients c ON c.id = p.client_id ORDER BY p.id DESC`)).rows as { id: number; title: string; client_name: string | null }[])
    .map((p) => ({ id: p.id, title: p.title, clientName: p.client_name }));
  const categories = await db.select().from(schema.equipmentCategories);
  const rows = await db.select().from(schema.equipment).orderBy(asc(schema.equipment.name));
  const label = (id: number | null) => {
    const c = categories.find((x) => x.id === id);
    if (!c) return "Sans catégorie";
    const p = categories.find((x) => x.id === c.parentId);
    return p ? `${p.name} › ${c.name}` : c.name;
  };
  const equipment = await Promise.all(rows.map(async (e) => ({
    id: e.id, ref: e.ref, name: e.name, quantity: e.quantity, condition: e.condition,
    availability: e.availability, categoryId: e.categoryId, catLabel: label(e.categoryId),
    available: await qtyAvailable(e.id, e.quantity, exceptSlip),
  })));
  return { people, projects, equipment };
}
