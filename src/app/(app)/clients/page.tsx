import Link from "next/link";
import { sql, type SQL } from "drizzle-orm";
import { ChevronLeft, ChevronRight, FolderKanban, Mail, Phone, Plus, Search, Users, Wallet } from "lucide-react";
import { db } from "@/db";
import { requirePerm, can, canFinance } from "@/lib/auth";
import { CLIENT_TYPES, fdj } from "@/lib/format";
import { Avatar, PageHeader, Stat } from "@/components/ui";
import { Flash } from "@/components/Flash";
import { Modal } from "@/components/Modal";
import { AutoFilter, FilterPending } from "../projets/AutoFilter";
import { NewClientModal } from "./NewClientModal";
import { createClient } from "./actions";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 50;

const TYPE_COLOR: Record<string, string> = {
  particulier: "#C46B2C", entreprise: "#2C3E50", restaurant: "#8E3B46", hotel: "#6C4AB6",
  association: "#1F6F5B", etablissement_public: "#3D5A80", institution: "#2E86AB",
};
const SORTS = { nom: "Nom (A → Z)", recents: "Plus récents", du: "Reste dû", facture: "Montant facturé", projets: "Nombre de projets" } as const;

type Row = {
  id: number; name: string; acronym: string | null; type: string; contact_name: string | null; phone: string | null; email: string | null;
  projects: number; active_projects: number; invoiced: number; paid: number;
};

export default async function ClientsPage({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const user = await requirePerm("clients");
  const write = can(user, "clients", "write");
  const money = canFinance(user);
  const q = (searchParams.q ?? "").trim();
  const type = searchParams.type && searchParams.type in CLIENT_TYPES ? searchParams.type : "";
  const owing = searchParams.du === "1";
  const sort = (searchParams.tri && searchParams.tri in SORTS ? searchParams.tri : "nom") as keyof typeof SORTS;
  const page = Math.max(1, Number(searchParams.page) || 1);

  const INVOICED = sql`COALESCE((SELECT SUM(total) FROM invoices i WHERE i.client_id = c.id AND i.status <> 'annulee'), 0)`;
  const PAID = sql`COALESCE((SELECT SUM(pa.amount) FROM payments pa JOIN invoices i ON i.id = pa.invoice_id WHERE i.client_id = c.id AND i.status <> 'annulee'), 0)`;
  const where: SQL[] = [sql`TRUE`];
  if (q) where.push(sql`(c.name ILIKE ${"%" + q + "%"} OR c.acronym ILIKE ${"%" + q + "%"} OR c.contact_name ILIKE ${"%" + q + "%"} OR c.phone ILIKE ${"%" + q + "%"} OR c.email ILIKE ${"%" + q + "%"})`);
  if (owing) where.push(sql`${INVOICED} - ${PAID} > 0`);
  const base = sql.join(where, sql` AND `);
  const withType = type ? sql`${base} AND c.type = ${type}` : base;

  // Compteurs par type (pour les onglets) et totaux.
  const byType = (await db.execute(sql`SELECT c.type, COUNT(*)::int AS n FROM clients c WHERE ${base} GROUP BY 1`)).rows as { type: string; n: number }[];
  const [tot] = (await db.execute(sql`
    SELECT COUNT(*)::int AS n,
      COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM projects p WHERE p.client_id = c.id AND p.status NOT IN ('livre', 'cloture', 'annule')))::int AS active,
      COALESCE(SUM(${INVOICED}), 0)::bigint AS invoiced,
      COALESCE(SUM(${PAID}), 0)::bigint AS paid,
      COUNT(*) FILTER (WHERE ${INVOICED} - ${PAID} > 0)::int AS owing
    FROM clients c`)).rows as { n: number; active: number; invoiced: number; paid: number; owing: number }[];
  const total = byType.filter((t) => !type || t.type === type).reduce((s, t) => s + t.n, 0);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = Math.min(page, pages);

  const order = {
    nom: sql`c.name`,
    recents: sql`c.id DESC`,
    du: sql`(${INVOICED} - ${PAID}) DESC, c.name`,
    facture: sql`${INVOICED} DESC, c.name`,
    projets: sql`projects DESC, c.name`,
  }[sort];
  const rows = (await db.execute(sql`
    SELECT c.id, c.name, c.acronym, c.type, c.contact_name, c.phone, c.email,
      (SELECT count(*) FROM projects p WHERE p.client_id = c.id)::int AS projects,
      (SELECT count(*) FROM projects p WHERE p.client_id = c.id AND p.status NOT IN ('livre', 'cloture', 'annule'))::int AS active_projects,
      ${INVOICED}::int AS invoiced, ${PAID}::int AS paid
    FROM clients c WHERE ${withType}
    ORDER BY ${order}
    LIMIT ${PAGE_SIZE} OFFSET ${(current - 1) * PAGE_SIZE}`)).rows as Row[];

  const keep = new URLSearchParams();
  for (const [k, v] of Object.entries(searchParams)) if (v && !["nouveau", "e", "ok", "back"].includes(k)) keep.set(k, v);
  const link = (patch: Record<string, string | null>) => {
    const u = new URLSearchParams(keep);
    for (const [k, v] of Object.entries(patch)) v ? u.set(k, v) : u.delete(k);
    const s = u.toString();
    return `/clients${s ? `?${s}` : ""}`;
  };
  const here = link({});
  const back = searchParams.back && searchParams.back.startsWith("/") && !searchParams.back.startsWith("//") ? searchParams.back : undefined;
  const existing = write && searchParams.nouveau
    ? (await db.execute(sql`SELECT id, name, phone FROM clients ORDER BY name`)).rows as { id: number; name: string; phone: string | null }[]
    : null;
  const allCount = byType.reduce((s, t) => s + t.n, 0);
  const filtered = !!(q || owing);

  return (
    <>
      <PageHeader
        title="Clients"
        subtitle="Particuliers, entreprises et institutions avec qui vous travaillez."
        actions={write && <Link href={link({ nouveau: "1" })} scroll={false} className="btn-gold"><Plus size={16} /> Nouveau client</Link>}
      />
      <Flash message={searchParams.ok === "supprime" ? "Client supprimé." : ""} clear={["ok"]} />

      <div className={`mb-6 grid grid-cols-2 gap-3 ${money ? "xl:grid-cols-4" : "xl:grid-cols-2"}`}>
        <Stat label="Clients" value={tot?.n ?? 0} icon={<Users size={18} />} />
        <Stat label="Avec un projet en cours" value={tot?.active ?? 0} tone="blue" icon={<FolderKanban size={18} />} />
        {money && <Stat label="Total facturé" value={fdj(Number(tot?.invoiced ?? 0))} tone="gold" icon={<Wallet size={18} />} />}
        {money && (
          <Stat label="Reste à encaisser" value={fdj(Number(tot?.invoiced ?? 0) - Number(tot?.paid ?? 0))}
            hint={tot?.owing ? <Link href={link({ du: "1", page: null })} className="font-semibold text-red-700 underline-offset-2 hover:underline">{tot.owing} client{tot.owing > 1 ? "s" : ""} à relancer</Link> : "Tout est encaissé"}
            tone={tot?.owing ? "red" : "green"} />
        )}
      </div>

      <nav aria-label="Types de client" className="-mx-1 mb-4 flex gap-1 overflow-x-auto px-1 pb-1">
        {[{ key: "", label: "Tous", n: allCount }, ...Object.entries(CLIENT_TYPES).map(([k, v]) => ({ key: k, label: v, n: byType.find((t) => t.type === k)?.n ?? 0 })).filter((t) => t.n > 0 || t.key === type)].map((t) => {
          const active = t.key === type;
          return (
            <Link key={t.key || "tous"} href={link({ type: t.key || null, page: null })} aria-current={active ? "page" : undefined}
              className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition ${active ? "bg-navy text-white" : "text-navy-600 hover:bg-white hover:text-navy"}`}>
              {t.label}
              <span className={`min-w-[1.5rem] rounded-full px-1.5 py-0.5 text-center text-xs font-bold tabular-nums ${active ? "bg-white/20 text-white" : "bg-navy-100/70 text-navy-600"}`}>{t.n}</span>
            </Link>
          );
        })}
      </nav>

      <AutoFilter className="card mb-4 flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
        {type && <input type="hidden" name="type" value={type} />}
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Rechercher un client</span>
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-600/50" />
          <input type="search" name="q" defaultValue={q} placeholder="Nom, sigle, contact, téléphone, e-mail…" className="input pl-9" />
        </label>
        {money && (
          <label className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-semibold transition ${owing ? "border-red-200 bg-red-50 text-red-700" : "border-navy-200 bg-white text-navy-700 hover:bg-navy-50"}`}>
            <input type="checkbox" name="du" value="1" defaultChecked={owing} className="h-4 w-4 accent-red-600" /> Reste dû
          </label>
        )}
        <span className="block sm:w-52">
          <select name="tri" defaultValue={sort === "nom" ? "" : sort} className="input" aria-label="Trier">
            {Object.entries(SORTS).filter(([k]) => money || (k !== "du" && k !== "facture")).map(([k, v]) => <option key={k} value={k === "nom" ? "" : k}>{v}</option>)}
          </select>
        </span>
        <FilterPending />
      </AutoFilter>

      {rows.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 px-6 py-14 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-navy-50 text-navy-600"><Users size={22} /></span>
          <p className="font-bold text-navy">{filtered || type ? "Aucun client ne correspond" : "Aucun client pour l'instant"}</p>
          {filtered || type
            ? <Link href="/clients" className="link">Effacer les filtres</Link>
            : write && <Link href={link({ nouveau: "1" })} scroll={false} className="btn-gold"><Plus size={16} /> Créer le premier client</Link>}
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className={`hidden border-b border-navy-100 bg-navy-50/50 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-navy-600/70 md:grid ${money ? "md:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_90px_minmax(0,1.3fr)]" : "md:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_90px]"}`}>
            <span>Client</span><span>Contact</span><span className="text-center">Projets</span>{money && <span className="text-right">Facturé · reste dû</span>}
          </div>
          <ul className="divide-y divide-navy-100">
            {rows.map((c) => {
              const due = c.invoiced - c.paid;
              const ratio = c.invoiced ? Math.min(100, Math.round((c.paid / c.invoiced) * 100)) : 0;
              return (
                <li key={c.id} className={`group relative grid items-center gap-x-4 gap-y-2 px-4 py-3 transition-colors hover:bg-navy-50/50 ${money ? "md:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_90px_minmax(0,1.3fr)]" : "md:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_90px]"}`}>
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={c.name} color={TYPE_COLOR[c.type]} size={38} />
                    <div className="min-w-0">
                      <Link href={`/clients/${c.id}`} className="block truncate font-bold text-navy after:absolute after:inset-0 after:content-[''] group-hover:underline">
                        {c.name}{c.acronym && <span className="ml-1.5 font-normal text-navy-600/60">({c.acronym})</span>}
                      </Link>
                      <span className="text-xs text-navy-600/65">{CLIENT_TYPES[c.type] ?? c.type}</span>
                    </div>
                  </div>
                  <div className="min-w-0 pl-[50px] text-sm md:pl-0">
                    {c.contact_name && <p className="truncate font-semibold text-navy-700">{c.contact_name}</p>}
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-navy-600/80">
                      {c.phone && <a href={`tel:${c.phone.replace(/\s/g, "")}`} className="relative z-10 inline-flex items-center gap-1 hover:text-navy hover:underline"><Phone size={12} /> {c.phone}</a>}
                      {c.email && <a href={`mailto:${c.email}`} className="relative z-10 inline-flex min-w-0 items-center gap-1 truncate hover:text-navy hover:underline"><Mail size={12} /> <span className="truncate">{c.email}</span></a>}
                      {!c.phone && !c.email && !c.contact_name && <span className="hidden text-navy-600/45 md:inline">Aucune coordonnée</span>}
                    </p>
                  </div>
                  <div className={`pl-[50px] text-sm md:pl-0 md:text-center ${c.projects === 0 ? "hidden md:block" : ""}`}>
                    {c.projects === 0 ? <span className="text-navy-600/45">—</span> : (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-navy">
                        <FolderKanban size={14} className="text-navy-600/50 md:hidden" />{c.projects}
                        {c.active_projects > 0 && <span className="badge-blue">{c.active_projects} en cours</span>}
                      </span>
                    )}
                  </div>
                  {money && (
                    <div className={`pl-[50px] text-sm md:pl-0 md:text-right ${c.invoiced === 0 ? "hidden md:block" : ""}`}>
                      {c.invoiced === 0 ? <span className="text-navy-600/45">Non facturé</span> : (
                        <>
                          <p className="tabular-nums"><span className="text-navy-600/75">{fdj(c.invoiced)}</span>{due > 0 ? <span className="ml-2 font-bold text-red-700">· {fdj(due)} dû</span> : <span className="ml-2 font-semibold text-emerald-700">· soldé</span>}</p>
                          <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-navy-100 md:ml-auto md:w-40" aria-hidden><span className={`block h-full rounded-full ${due > 0 ? "bg-gold" : "bg-emerald-500"}`} style={{ width: `${ratio}%` }} /></span>
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {pages > 1 && (
        <nav aria-label="Pagination" className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
          <span className="text-navy-600/80">{(current - 1) * PAGE_SIZE + 1}–{Math.min(current * PAGE_SIZE, total)} sur {total}</span>
          <span className="flex items-center gap-1">
            {current > 1 && <Link href={link({ page: current > 2 ? String(current - 1) : null })} className="btn-ghost btn-sm"><ChevronLeft size={15} /> Précédent</Link>}
            <span className="px-2 font-semibold text-navy">Page {current} / {pages}</span>
            {current < pages && <Link href={link({ page: String(current + 1) })} className="btn-ghost btn-sm">Suivant <ChevronRight size={15} /></Link>}
          </span>
        </nav>
      )}

      {existing && (
        <Modal closeHref={back ?? here} labelledBy="client-modal-title" width="max-w-2xl">
          <NewClientModal action={createClient} closeHref={back ?? here} back={back} existing={existing} error={searchParams.e === "nom" ? "Le nom du client est obligatoire." : undefined} />
        </Modal>
      )}
    </>
  );
}
