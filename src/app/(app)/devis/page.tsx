import Link from "next/link";
import { sql, type SQL } from "drizzle-orm";
import { CalendarClock, CheckCircle2, FileText, Percent, Plus, Receipt, Search, Send } from "lucide-react";
import { db } from "@/db";
import { requirePerm, can } from "@/lib/auth";
import { QUOTE_STATUS, fdj, today } from "@/lib/format";
import { Avatar, PageHeader, QuoteBadge, Stat } from "@/components/ui";
import { ListEmpty, Pager, ViewTabs, daysBetween, linker, pageOf, shortDate } from "@/components/listing";
import { AutoFilter, FilterPending } from "../projets/AutoFilter";
import { convertToInvoice } from "./actions";

export const dynamic = "force-dynamic";
const SIZE = 40;

const BAR: Record<string, string> = { brouillon: "bg-navy-200", envoye: "bg-sky-500", accepte: "bg-emerald-500", refuse: "bg-red-400", expire: "bg-amber-400" };
const SORTS = { recents: "Plus récents", montant: "Montant", validite: "Fin de validité", client: "Client (A → Z)" } as const;

type Row = {
  id: number; number: string; subject: string; status: string; total: number; issue_date: string; valid_until: string | null;
  client_id: number; client_name: string; project_title: string | null; invoice_id: number | null; sent_at: string | null; signed_at: string | null;
};

export default async function QuotesPage({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const user = await requirePerm("devis");
  const write = can(user, "devis", "write");
  const canInvoice = can(user, "factures", "write");
  const day = today();
  const q = (searchParams.q ?? "").trim();
  const view = searchParams.status ?? "";
  const sort = (searchParams.tri && searchParams.tri in SORTS ? searchParams.tri : "recents") as keyof typeof SORTS;

  const search: SQL = q ? sql`(qu.number ILIKE ${"%" + q + "%"} OR qu.subject ILIKE ${"%" + q + "%"} OR c.name ILIKE ${"%" + q + "%"})` : sql`TRUE`;
  const INVOICED = sql`EXISTS (SELECT 1 FROM invoices i WHERE i.quote_id = qu.id)`;
  const SOON = sql`(qu.status = 'envoye' AND qu.valid_until IS NOT NULL AND qu.valid_until BETWEEN ${day}::date AND (${day}::date + 7))`;
  const viewSql: Record<string, SQL> = {
    "": sql`TRUE`,
    a_facturer: sql`qu.status = 'accepte' AND NOT ${INVOICED}`,
    bientot: SOON,
    ...Object.fromEntries(Object.keys(QUOTE_STATUS).map((k) => [k, sql`qu.status = ${k}`])),
  };
  const active = view in viewSql ? view : "";

  const FROM = sql`FROM quotes qu JOIN clients c ON c.id = qu.client_id LEFT JOIN projects p ON p.id = qu.project_id`;
  const [k] = (await db.execute(sql`
    SELECT COUNT(*)::int AS tous,
      COUNT(*) FILTER (WHERE qu.status = 'brouillon')::int AS brouillon,
      COUNT(*) FILTER (WHERE qu.status = 'envoye')::int AS envoye,
      COUNT(*) FILTER (WHERE qu.status = 'accepte')::int AS accepte,
      COUNT(*) FILTER (WHERE qu.status = 'refuse')::int AS refuse,
      COUNT(*) FILTER (WHERE qu.status = 'expire')::int AS expire,
      COUNT(*) FILTER (WHERE qu.status = 'accepte' AND NOT ${INVOICED})::int AS a_facturer,
      COUNT(*) FILTER (WHERE ${SOON})::int AS bientot
    ${FROM} WHERE ${search}`)).rows as Record<string, number>[];
  const [m] = (await db.execute(sql`
    SELECT COALESCE(SUM(total) FILTER (WHERE status = 'envoye'), 0)::bigint AS pending,
      COALESCE(SUM(total) FILTER (WHERE status = 'accepte' AND NOT EXISTS (SELECT 1 FROM invoices i WHERE i.quote_id = quotes.id)), 0)::bigint AS to_invoice,
      COUNT(*) FILTER (WHERE status = 'accepte' AND issue_date >= ${day}::date - 365)::int AS won,
      COUNT(*) FILTER (WHERE status IN ('accepte', 'refuse', 'expire') AND issue_date >= ${day}::date - 365)::int AS decided,
      COALESCE(SUM(total) FILTER (WHERE status = 'accepte' AND to_char(issue_date, 'YYYY') = ${day.slice(0, 4)}), 0)::bigint AS won_year
    FROM quotes`)).rows as Record<string, number>[];
  const rate = Number(m?.decided) ? Math.round((Number(m.won) / Number(m.decided)) * 100) : null;

  const count = (key: string) => Number(k?.[key || "tous"] ?? 0);
  const total = count(active);
  const page = pageOf(searchParams.page, total, SIZE);
  const order = { recents: sql`qu.issue_date DESC, qu.id DESC`, montant: sql`qu.total DESC, qu.id DESC`, validite: sql`qu.valid_until NULLS LAST, qu.id DESC`, client: sql`c.name, qu.issue_date DESC` }[sort];
  const rows = (await db.execute(sql`
    SELECT qu.id, qu.number, qu.subject, qu.status, qu.total, qu.issue_date::text AS issue_date, qu.valid_until::text AS valid_until,
      qu.sent_at, qu.signed_at, qu.client_id, c.name AS client_name, p.title AS project_title,
      (SELECT id FROM invoices i WHERE i.quote_id = qu.id LIMIT 1) AS invoice_id
    ${FROM} WHERE ${search} AND ${viewSql[active]}
    ORDER BY ${order} LIMIT ${SIZE} OFFSET ${(page - 1) * SIZE}`)).rows as Row[];

  const link = linker("/devis", searchParams);
  const tabs = [
    { key: "", label: "Tous", n: count("") },
    { key: "brouillon", label: "Brouillons", n: count("brouillon") },
    { key: "envoye", label: "Envoyés", n: count("envoye") },
    { key: "bientot", label: "Expirent sous 7 j", n: count("bientot"), alert: true },
    { key: "accepte", label: "Acceptés", n: count("accepte") },
    { key: "a_facturer", label: "À facturer", n: count("a_facturer"), alert: true },
    { key: "refuse", label: "Refusés", n: count("refuse") },
    { key: "expire", label: "Expirés", n: count("expire") },
  ];

  return (
    <>
      <PageHeader
        title="Devis"
        subtitle="Propositions commerciales, de l'envoi à la signature et à la facture."
        actions={write && <Link href="/devis/nouveau" className="btn-gold"><Plus size={16} /> Nouveau devis</Link>}
      />

      <div className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="En attente de réponse" value={fdj(Number(m?.pending ?? 0))} hint={`${count("envoye")} devis envoyé${count("envoye") > 1 ? "s" : ""}`} tone="blue" icon={<Send size={18} />} />
        <Stat label="Acceptés à facturer" value={fdj(Number(m?.to_invoice ?? 0))} hint={count("a_facturer") ? <Link href={link({ status: "a_facturer", page: null })} className="font-semibold text-amber-800 hover:underline">{count("a_facturer")} devis à convertir</Link> : "Rien en attente"} tone={count("a_facturer") ? "gold" : "navy"} icon={<Receipt size={18} />} />
        <Stat label="Taux d'acceptation" value={rate === null ? "—" : `${rate} %`} hint="Sur les 12 derniers mois" tone={rate !== null && rate >= 50 ? "green" : "navy"} icon={<Percent size={18} />} />
        <Stat label={`Signé en ${day.slice(0, 4)}`} value={fdj(Number(m?.won_year ?? 0))} hint="Devis acceptés cette année" tone="green" icon={<CheckCircle2 size={18} />} />
      </div>

      <ViewTabs tabs={tabs} active={active} hrefFor={(key) => link({ status: key, page: null })} />

      <AutoFilter className="card mb-4 flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
        {active && <input type="hidden" name="status" value={active} />}
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Rechercher un devis</span>
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-600/50" />
          <input type="search" name="q" defaultValue={q} placeholder="N° de devis, objet ou client…" className="input pl-9" />
        </label>
        <span className="block sm:w-52">
          <select name="tri" defaultValue={sort === "recents" ? "" : sort} className="input" aria-label="Trier">
            {Object.entries(SORTS).map(([key, v]) => <option key={key} value={key === "recents" ? "" : key}>{v}</option>)}
          </select>
        </span>
        <FilterPending />
      </AutoFilter>

      {rows.length === 0 ? (
        <ListEmpty icon={<FileText size={22} />} title={q || active ? "Aucun devis ne correspond" : "Aucun devis pour l'instant"}>
          {q || active ? <Link href="/devis" className="link">Voir tous les devis</Link>
            : write && <Link href="/devis/nouveau" className="btn-gold"><Plus size={16} /> Créer le premier devis</Link>}
        </ListEmpty>
      ) : (
        <ul className="card divide-y divide-navy-100 overflow-hidden">
          {rows.map((r) => {
            const left = r.valid_until ? daysBetween(day, r.valid_until) : null;
            const expiring = r.status === "envoye" && left !== null && left >= 0 && left <= 7;
            const lapsed = r.status === "envoye" && left !== null && left < 0;
            return (
              <li key={r.id} className="group relative flex flex-wrap items-center gap-x-5 gap-y-2 py-3.5 pl-5 pr-4 transition-colors hover:bg-navy-50/50">
                <span className={`absolute inset-y-0 left-0 w-1 ${BAR[r.status] ?? "bg-navy-200"}`} aria-hidden />
                <div className="flex min-w-0 flex-1 basis-72 items-center gap-3">
                  <Avatar name={r.client_name} color="#2C3E50" size={36} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/devis/${r.id}`} className="truncate font-bold text-navy after:absolute after:inset-0 after:content-[''] group-hover:underline">{r.client_name}</Link>
                      <QuoteBadge s={r.status} />
                      {r.signed_at && <span className="badge-green">Signé en ligne</span>}
                    </div>
                    <p className="truncate text-sm text-navy-600/75">
                      <span className="font-mono text-xs text-navy-600/60">{r.number}</span> · {r.subject}{r.project_title ? ` · ${r.project_title}` : ""}
                    </p>
                  </div>
                </div>

                <div className="pl-[48px] text-sm sm:w-40 sm:pl-0">
                  <p className="text-navy-600/75">Émis le {shortDate(r.issue_date, day)}</p>
                  {r.valid_until && (
                    <p className={`flex items-center gap-1 ${expiring ? "font-bold text-amber-800" : lapsed ? "font-bold text-red-700" : "text-navy-600/60"}`}>
                      <CalendarClock size={12} />
                      {expiring ? (left === 0 ? "Expire aujourd'hui" : `Expire dans ${left} j`) : lapsed ? `Expiré depuis ${-left!} j` : `Valable → ${shortDate(r.valid_until, day)}`}
                    </p>
                  )}
                </div>

                <div className="ml-auto flex items-center gap-3">
                  <span className="w-32 text-right text-base font-bold tabular-nums text-navy">{fdj(r.total)}</span>
                  <span className="flex justify-end sm:w-[104px]">
                  {r.invoice_id ? (
                    <Link href={`/factures/${r.invoice_id}`} className="relative z-10 inline-flex h-8 items-center gap-1.5 rounded-md border border-navy-100 bg-white px-2.5 text-xs font-semibold text-navy-700 hover:bg-navy-50"><Receipt size={13} /> Facture</Link>
                  ) : r.status === "accepte" && canInvoice ? (
                    <form action={convertToInvoice.bind(null, r.id)} className="relative z-10">
                      <button className="btn-gold btn-sm"><Receipt size={13} /> Facturer</button>
                    </form>
                  ) : null}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Pager page={page} size={SIZE} total={total} hrefFor={(p) => link({ page: p > 1 ? p : null })} />
    </>
  );
}
