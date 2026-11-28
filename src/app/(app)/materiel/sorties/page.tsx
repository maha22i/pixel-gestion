import Link from "next/link";
import { sql, type SQL } from "drizzle-orm";
import { AlertTriangle, ArrowRight, ChevronLeft, ChevronRight, ClipboardCheck, FileClock, Filter, MapPin, Package, PackageOpen, Plus, RotateCcw } from "lucide-react";
import { db } from "@/db";
import { can, requirePerm } from "@/lib/auth";
import { SLIP_STATUS } from "@/lib/equipmentLabels";
import { notifyOverdueSlips, toLocalInput } from "@/lib/equipmentSlips";
import { Avatar, PageHeader, Stat } from "@/components/ui";
import { Flash } from "@/components/Flash";
import { Modal } from "@/components/Modal";
import { SlipForm } from "./SlipForm";
import { slipFormData } from "./formData";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 30;

const TABS = [
  { key: "", label: "Tous" },
  { key: "retard", label: "En retard" },
  { key: "sorti", label: "Sortis" },
  { key: "attente_controle", label: "À contrôler" },
  { key: "brouillon", label: "Brouillons" },
  { key: "cloture", label: "Clôturés" },
  { key: "cloture_anomalies", label: "Anomalies" },
] as const;

const STATUS_STYLE: Record<string, { badge: string; bar: string }> = {
  brouillon: { badge: "badge-gray", bar: "bg-navy-200" },
  sorti: { badge: "badge-blue", bar: "bg-sky-500" },
  attente_controle: { badge: "badge-gold", bar: "bg-gold" },
  cloture: { badge: "badge-green", bar: "bg-emerald-500" },
  cloture_anomalies: { badge: "badge-red", bar: "bg-red-500" },
};

const ERR: Record<string, string> = {
  lignes: "Ajoutez au moins un matériel.",
  resp: "Choisissez la personne responsable du matériel.",
  equipe: "Choisissez au moins une personne.",
};

type Row = {
  id: number; number: string; status: string; out_at: string; expected_return_at: string; location: string | null;
  project_title: string | null; client_name: string | null; off_project_reason: string | null;
  n_items: number; n_units: number; overdue: boolean;
  team: { id: number; name: string; color: string | null }[] | null;
};

const when = (iso: string) => {
  const d = new Date(iso);
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) + " · " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
};

export default async function SortiesPage({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const user = await requirePerm("materiel");
  const write = can(user, "materiel", "write");
  await notifyOverdueSlips();
  const tab = TABS.find((t) => t.key === (searchParams.status ?? ""))?.key ?? "";
  const projet = Number(searchParams.projet) || 0;
  const personne = Number(searchParams.personne) || 0;
  const from = /^\d{4}-\d{2}-\d{2}$/.test(searchParams.from ?? "") ? searchParams.from! : "";
  const to = /^\d{4}-\d{2}-\d{2}$/.test(searchParams.to ?? "") ? searchParams.to! : "";
  const page = Math.max(1, Number(searchParams.page) || 1);

  const where: SQL[] = [sql`(${write} = true OR EXISTS (SELECT 1 FROM equipment_slip_members m WHERE m.slip_id = s.id AND m.user_id = ${user.id}))`];
  if (projet) where.push(sql`s.project_id = ${projet}`);
  if (personne) where.push(sql`EXISTS (SELECT 1 FROM equipment_slip_members m WHERE m.slip_id = s.id AND m.user_id = ${personne})`);
  if (from) where.push(sql`s.out_at::date >= ${from}::date`);
  if (to) where.push(sql`s.out_at::date <= ${to}::date`);
  const base = sql.join(where, sql` AND `);
  const OVERDUE = sql`(s.status IN ('sorti', 'attente_controle') AND s.expected_return_at < now())`;
  const tabSql = tab === "retard" ? OVERDUE : tab ? sql`s.status = ${tab}` : sql`TRUE`;

  const [c] = (await db.execute(sql`
    SELECT COUNT(*)::int AS tous,
      COUNT(*) FILTER (WHERE ${OVERDUE})::int AS retard,
      COUNT(*) FILTER (WHERE s.status = 'sorti')::int AS sorti,
      COUNT(*) FILTER (WHERE s.status = 'attente_controle')::int AS attente_controle,
      COUNT(*) FILTER (WHERE s.status = 'brouillon')::int AS brouillon,
      COUNT(*) FILTER (WHERE s.status = 'cloture')::int AS cloture,
      COUNT(*) FILTER (WHERE s.status = 'cloture_anomalies')::int AS cloture_anomalies,
      COALESCE(SUM((SELECT SUM(i.quantity) FROM equipment_slip_items i WHERE i.slip_id = s.id)) FILTER (WHERE s.status IN ('sorti', 'attente_controle')), 0)::int AS units_out
    FROM equipment_slips s WHERE ${base}`)).rows as Record<string, number>[];
  const count = (k: string) => Number(c?.[k || "tous"] ?? 0);
  const total = count(tab);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = Math.min(page, pages);

  const rows = (await db.execute(sql`
    SELECT s.id, s.number, s.status, s.out_at, s.expected_return_at, s.location, s.off_project_reason,
      p.title AS project_title, cl.name AS client_name,
      (SELECT COUNT(*)::int FROM equipment_slip_items i WHERE i.slip_id = s.id) AS n_items,
      (SELECT COALESCE(SUM(i.quantity), 0)::int FROM equipment_slip_items i WHERE i.slip_id = s.id) AS n_units,
      (SELECT json_agg(json_build_object('id', u.id, 'name', u.name, 'color', u.color) ORDER BY u.name)
         FROM equipment_slip_members m JOIN users u ON u.id = m.user_id WHERE m.slip_id = s.id) AS team,
      ${OVERDUE} AS overdue
    FROM equipment_slips s
    LEFT JOIN projects p ON p.id = s.project_id
    LEFT JOIN clients cl ON cl.id = p.client_id
    WHERE ${base} AND ${tabSql}
    ORDER BY (${OVERDUE}) DESC, s.out_at DESC, s.id DESC
    LIMIT ${PAGE_SIZE} OFFSET ${(current - 1) * PAGE_SIZE}`)).rows as Row[];

  const projects = (await db.execute(sql`SELECT DISTINCT p.id, p.title FROM projects p JOIN equipment_slips s ON s.project_id = p.id ORDER BY p.title`)).rows as { id: number; title: string }[];
  const people = (await db.execute(sql`SELECT DISTINCT u.id, u.name FROM users u JOIN equipment_slip_members m ON m.user_id = u.id ORDER BY u.name`)).rows as { id: number; name: string }[];

  const keep = new URLSearchParams();
  for (const [k, v] of Object.entries(searchParams)) if (v && !["nouveau", "err", "msg", "ok", "projet_bon", "materiel"].includes(k)) keep.set(k, v);
  const link = (patch: Record<string, string | null>) => {
    const u = new URLSearchParams(keep);
    for (const [k, v] of Object.entries(patch)) v ? u.set(k, v) : u.delete(k);
    const s = u.toString();
    return `/materiel/sorties${s ? `?${s}` : ""}`;
  };
  const here = link({});
  const filtered = !!(projet || personne || from || to);

  const modal = write && searchParams.nouveau ? await slipFormData() : null;
  const now = new Date();
  const later = new Date(now.getTime() + 24 * 3600 * 1000);
  const modalError = searchParams.err === "stock" ? searchParams.msg ?? "Stock insuffisant." : ERR[searchParams.err ?? ""];

  return (
    <>
      <PageHeader
        title="Sorties de matériel"
        subtitle="Bons de sortie, retours et contrôle du matériel."
        back={{ href: "/materiel", label: "Matériel" }}
        actions={write ? <Link className="btn-gold" href={link({ nouveau: "1" })} scroll={false}><Plus size={16} /> Nouveau bon</Link> : undefined}
      />
      <Flash message={searchParams.ok === "supprime" ? "Bon supprimé." : ""} clear={["ok"]} />

      <div className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Sur le terrain" value={count("sorti")} hint={`${c?.units_out ?? 0} unité${Number(c?.units_out) > 1 ? "s" : ""} hors du stock`} tone="blue" icon={<PackageOpen size={18} />} />
        <Stat label="Retours en retard" value={count("retard")} hint={count("retard") ? "À relancer" : "Aucun retard"} tone={count("retard") ? "red" : "green"} icon={<AlertTriangle size={18} />} />
        <Stat label="À contrôler" value={count("attente_controle")} hint="Matériel rapporté, à vérifier" tone={count("attente_controle") ? "gold" : "navy"} icon={<ClipboardCheck size={18} />} />
        <Stat label="Brouillons" value={count("brouillon")} hint="Bons pas encore validés" icon={<FileClock size={18} />} />
      </div>

      <nav aria-label="Statut" className="-mx-1 mb-4 flex gap-1 overflow-x-auto px-1 pb-1">
        {TABS.map((t) => {
          const n = count(t.key);
          const active = t.key === tab;
          const alert = (t.key === "retard" || t.key === "cloture_anomalies") && n > 0;
          return (
            <Link key={t.key || "tous"} href={link({ status: t.key || null, page: null })} aria-current={active ? "page" : undefined}
              className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition ${active ? "bg-navy text-white" : "text-navy-600 hover:bg-white hover:text-navy"}`}>
              {t.label}
              <span className={`min-w-[1.5rem] rounded-full px-1.5 py-0.5 text-center text-xs font-bold tabular-nums ${active ? "bg-white/20 text-white" : alert ? "bg-red-100 text-red-700" : "bg-navy-100/70 text-navy-600"}`}>{n}</span>
            </Link>
          );
        })}
      </nav>

      <form className="card mb-4 grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto_auto]">
        {tab && <input type="hidden" name="status" value={tab} />}
        <select name="projet" defaultValue={projet || ""} className="input" aria-label="Projet">
          <option value="">Tous les projets</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
        <select name="personne" defaultValue={personne || ""} className="input" aria-label="Personne">
          <option value="">Toute l'équipe</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm text-navy-600"><span className="shrink-0">Du</span><input type="date" name="from" defaultValue={from} className="input" /></label>
        <label className="flex items-center gap-2 text-sm text-navy-600"><span className="shrink-0">au</span><input type="date" name="to" defaultValue={to} className="input" /></label>
        <span className="flex gap-2">
          <button className="btn-primary flex-1"><Filter size={15} /> Filtrer</button>
          {filtered && <Link href={link({ projet: null, personne: null, from: null, to: null, page: null })} className="btn-ghost" aria-label="Effacer les filtres" title="Effacer les filtres"><RotateCcw size={15} /></Link>}
        </span>
      </form>

      {rows.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 px-6 py-14 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-navy-50 text-navy-600"><Package size={22} /></span>
          <p className="font-bold text-navy">{tab === "retard" ? "Aucun retour en retard" : filtered ? "Aucun bon pour ces filtres" : "Aucun bon de sortie"}</p>
          {write && !filtered && tab === "" && <Link href={link({ nouveau: "1" })} scroll={false} className="btn-gold"><Plus size={16} /> Créer le premier bon</Link>}
        </div>
      ) : (
        <ul className="card divide-y divide-navy-100 overflow-hidden">
          {rows.map((r) => {
            const st = STATUS_STYLE[r.status] ?? STATUS_STYLE.brouillon;
            const team = r.team ?? [];
            const lateDays = r.overdue ? Math.max(1, Math.floor((now.getTime() - new Date(r.expected_return_at).getTime()) / 86400000)) : 0;
            return (
              <li key={r.id} className={`group relative flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5 pl-5 pr-4 transition-colors hover:bg-navy-50/50 ${r.overdue ? "bg-red-50/40" : ""}`}>
                <span className={`absolute inset-y-0 left-0 w-1 ${r.overdue ? "bg-red-500" : st.bar}`} aria-hidden />
                <div className="min-w-0 flex-1 basis-64">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/materiel/sorties/${r.id}`} className="font-mono text-sm font-bold text-navy after:absolute after:inset-0 after:content-[''] group-hover:underline">{r.number}</Link>
                    <span className={st.badge}>{SLIP_STATUS[r.status] ?? r.status}</span>
                    {r.overdue && <span className="badge-red"><AlertTriangle size={11} /> Retard de {lateDays} j</span>}
                  </div>
                  <p className="mt-1 truncate font-semibold text-navy">
                    {r.project_title ?? <span className="italic text-navy-600/80">Hors projet{r.off_project_reason ? ` · ${r.off_project_reason}` : ""}</span>}
                    {r.client_name && <span className="font-normal text-navy-600/70"> · {r.client_name}</span>}
                  </p>
                  {r.location && r.location !== "—" && <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-navy-600/65"><MapPin size={12} /> {r.location}</p>}
                </div>

                <div className="flex items-center gap-1.5 text-sm text-navy-700">
                  <span className="whitespace-nowrap">{when(r.out_at)}</span>
                  <ArrowRight size={14} className="shrink-0 text-navy-600/40" />
                  <span className={`whitespace-nowrap ${r.overdue ? "font-bold text-red-700" : ""}`}>{when(r.expected_return_at)}</span>
                </div>

                <span className="inline-flex w-24 items-center gap-1.5 text-sm text-navy-600" title={`${r.n_items} article(s), ${r.n_units} unité(s)`}>
                  <Package size={15} className="text-navy-600/50" /> {r.n_units} unité{r.n_units > 1 ? "s" : ""}
                </span>

                <span className="flex -space-x-2 sm:w-20 sm:justify-end" title={team.map((p) => p.name).join(", ")}>
                  {team.slice(0, 3).map((p) => <Avatar key={p.id} name={p.name} color={p.color} size={28} />)}
                  {team.length > 3 && <span className="grid h-7 w-7 place-items-center rounded-full bg-navy-100 text-[10px] font-bold text-navy ring-2 ring-white">+{team.length - 3}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {pages > 1 && (
        <nav aria-label="Pagination" className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
          <span className="text-navy-600/80">{(current - 1) * PAGE_SIZE + 1}–{Math.min(current * PAGE_SIZE, total)} sur {total}</span>
          <span className="flex items-center gap-1">
            {current > 1 ? <Link href={link({ page: current > 2 ? String(current - 1) : null })} className="btn-ghost btn-sm"><ChevronLeft size={15} /> Précédent</Link> : null}
            <span className="px-2 font-semibold text-navy">Page {current} / {pages}</span>
            {current < pages ? <Link href={link({ page: String(current + 1) })} className="btn-ghost btn-sm">Suivant <ChevronRight size={15} /></Link> : null}
          </span>
        </nav>
      )}

      {modal && (
        <Modal closeHref={here} labelledBy="slip-modal-title" width="max-w-3xl">
          <SlipForm
            people={modal.people}
            projects={modal.projects}
            equipment={modal.equipment}
            closeHref={here}
            error={modalError}
            initial={{
              projectId: Number(searchParams.projet_bon) || null, offProjectReason: null,
              outAt: toLocalInput(now), expectedReturn: toLocalInput(later),
              location: "", responsibleUserId: null, memberIds: [], notes: null,
              lines: (() => {
                const eq = modal.equipment.find((e) => e.id === Number(searchParams.materiel));
                return eq && eq.available > 0 ? [{ equipmentId: eq.id, quantity: 1, conditionOut: eq.condition, noteOut: "" }] : [];
              })(),
            }}
          />
        </Modal>
      )}
    </>
  );
}
