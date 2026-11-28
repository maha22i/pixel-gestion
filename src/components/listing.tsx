import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

/* Briques communes des listes (devis, factures, contrats…) : onglets avec compteurs, pagination, état vide. */

export type Tab = { key: string; label: string; n: number; alert?: boolean };

/** Onglets de vue avec compteur ; `alert` colore le compteur en rouge quand il n'est pas nul. */
export function ViewTabs({ tabs, active, hrefFor, label = "Vues" }: { tabs: Tab[]; active: string; hrefFor: (key: string) => string; label?: string }) {
  return (
    <nav aria-label={label} className="-mx-1 mb-4 flex gap-1 overflow-x-auto px-1 pb-1">
      {tabs.map((t) => {
        const on = t.key === active;
        return (
          <Link key={t.key || "tous"} href={hrefFor(t.key)} scroll={false} aria-current={on ? "page" : undefined}
            className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition ${on ? "bg-navy text-white" : "text-navy-600 hover:bg-white hover:text-navy"}`}>
            {t.label}
            <span className={`min-w-[1.5rem] rounded-full px-1.5 py-0.5 text-center text-xs font-bold tabular-nums ${on ? "bg-white/20 text-white" : t.alert && t.n > 0 ? "bg-red-100 text-red-700" : "bg-navy-100/70 text-navy-600"}`}>{t.n}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** Pagination « 1–50 sur 312 · Précédent / Suivant ». */
export function Pager({ page, size, total, hrefFor }: { page: number; size: number; total: number; hrefFor: (page: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pagination" className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
      <span className="text-navy-600/80">{(page - 1) * size + 1}–{Math.min(page * size, total)} sur {total}</span>
      <span className="flex items-center gap-1">
        {page > 1 ? <Link href={hrefFor(page - 1)} className="btn-ghost btn-sm"><ChevronLeft size={15} /> Précédent</Link> : null}
        <span className="px-2 font-semibold text-navy">Page {page} / {pages}</span>
        {page < pages ? <Link href={hrefFor(page + 1)} className="btn-ghost btn-sm">Suivant <ChevronRight size={15} /></Link> : null}
      </span>
    </nav>
  );
}

/** Page courante bornée au nombre de pages. */
export function pageOf(raw: string | undefined, total: number, size: number) {
  const pages = Math.max(1, Math.ceil(total / size));
  return Math.min(Math.max(1, Number(raw) || 1), pages);
}

/** Construit l'adresse d'une liste en partant des paramètres actuels. */
export function linker(path: string, current: Record<string, string | undefined>, drop: string[] = []) {
  const keep = new URLSearchParams();
  for (const [k, v] of Object.entries(current)) if (v && !drop.includes(k)) keep.set(k, v);
  return (patch: Record<string, string | number | null | undefined> = {}) => {
    const u = new URLSearchParams(keep);
    for (const [k, v] of Object.entries(patch)) (v === null || v === undefined || v === "" ? u.delete(k) : u.set(k, String(v)));
    const s = u.toString();
    return `${path}${s ? `?${s}` : ""}`;
  };
}

/** État vide d'une liste, avec une icône et des actions. */
export function ListEmpty({ icon, title, children }: { icon: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-14 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-navy-50 text-navy-600">{icon}</span>
      <p className="font-bold text-navy">{title}</p>
      {children && <div className="flex flex-col items-center gap-3 text-sm text-navy-600/75">{children}</div>}
    </div>
  );
}

/** Date courte : « 12 nov. 2026 » (année omise si c'est l'année en cours). */
export function shortDate(iso: string | null | undefined, today: string) {
  if (!iso) return "—";
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", ...(iso.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }) });
}

export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b.slice(0, 10)}T12:00:00Z`) - Date.parse(`${a.slice(0, 10)}T12:00:00Z`)) / 86400000);
