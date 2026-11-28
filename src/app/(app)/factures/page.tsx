import Link from "next/link";
import { AlertTriangle, HandCoins, Hourglass, Plus, Receipt, Search, Wallet } from "lucide-react";
import { requirePerm, can } from "@/lib/auth";
import { invoicesFinance } from "@/lib/finance";
import { fdj, today } from "@/lib/format";
import { Avatar, PageHeader, PayBadge, Stat } from "@/components/ui";
import { ListEmpty, Pager, ViewTabs, linker, pageOf, shortDate } from "@/components/listing";
import { AutoFilter, FilterPending } from "../projets/AutoFilter";

export const dynamic = "force-dynamic";
const SIZE = 40;
const SORTS = { recents: "Plus récentes", reste: "Reste à payer", montant: "Montant", client: "Client (A → Z)" } as const;

export default async function InvoicesPage({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const user = await requirePerm("factures");
  const write = can(user, "factures", "write");
  const pay = can(user, "paiements", "write");
  const day = today();
  const q = (searchParams.q ?? "").trim().toLowerCase();
  const view = searchParams.s ?? "";
  const sort = (searchParams.tri && searchParams.tri in SORTS ? searchParams.tri : "recents") as keyof typeof SORTS;

  const all = await invoicesFinance();
  const live = all.filter((i) => i.status !== "annulee");
  const searched = all.filter((i) => !q || `${i.number} ${i.subject} ${i.clientName} ${i.projectTitle ?? ""}`.toLowerCase().includes(q));
  const VIEWS: Record<string, (i: (typeof all)[number]) => boolean> = {
    "": () => true,
    impayees: (i) => i.remaining > 0,
    retard: (i) => i.overdue,
    non_payee: (i) => i.status !== "annulee" && i.paymentStatus === "non_payee",
    partielle: (i) => i.status !== "annulee" && (i.paymentStatus === "partielle" || i.paymentStatus === "acompte"),
    soldee: (i) => i.paymentStatus === "soldee",
    annulee: (i) => i.status === "annulee",
  };
  const active = view in VIEWS ? view : "";
  const list = searched.filter(VIEWS[active]);
  list.sort(
    sort === "reste" ? (a, b) => b.remaining - a.remaining
      : sort === "montant" ? (a, b) => b.total - a.total
        : sort === "client" ? (a, b) => a.clientName.localeCompare(b.clientName, "fr")
          : () => 0, // déjà triées par date
  );
  const page = pageOf(searchParams.page, list.length, SIZE);
  const rows = list.slice((page - 1) * SIZE, page * SIZE);

  const invoiced = live.reduce((a, i) => a + i.total, 0);
  const paid = live.reduce((a, i) => a + i.paid, 0);
  const overdue = live.filter((i) => i.overdue);
  const year = day.slice(0, 4);
  const yearInvoiced = live.filter((i) => i.issueDate.startsWith(year)).reduce((a, i) => a + i.total, 0);
  const n = (key: string) => searched.filter(VIEWS[key]).length;
  const link = linker("/factures", searchParams);
  const tabs = [
    { key: "", label: "Toutes", n: n("") },
    { key: "impayees", label: "À encaisser", n: n("impayees") },
    { key: "retard", label: "En retard", n: n("retard"), alert: true },
    { key: "non_payee", label: "Non payées", n: n("non_payee") },
    { key: "partielle", label: "Partiellement payées", n: n("partielle") },
    { key: "soldee", label: "Soldées", n: n("soldee") },
    { key: "annulee", label: "Annulées", n: n("annulee") },
  ];

  return (
    <>
      <PageHeader
        title="Factures"
        subtitle="Suivi de la facturation et des encaissements, facture par facture."
        actions={
          <>
            {can(user, "paiements") && <Link href="/paiements" className="btn-ghost"><Wallet size={16} /> Paiements</Link>}
            {write && <Link href="/factures/nouveau" className="btn-gold"><Plus size={16} /> Nouvelle facture</Link>}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label={`Facturé en ${year}`} value={fdj(yearInvoiced)} hint={`${fdj(invoiced)} au total`} icon={<Receipt size={18} />} />
        <Stat label="Encaissé" value={fdj(paid)} hint={invoiced ? `${Math.round((paid / invoiced) * 100)} % du facturé` : "—"} tone="green" icon={<Wallet size={18} />} />
        <Stat label="Reste à encaisser" value={fdj(invoiced - paid)} hint={`${live.filter((i) => i.remaining > 0).length} facture(s) ouverte(s)`} tone={invoiced - paid > 0 ? "gold" : "green"} icon={<Hourglass size={18} />} />
        <Stat label="En retard" value={fdj(overdue.reduce((a, i) => a + i.remaining, 0))}
          hint={overdue.length ? <Link href={link({ s: "retard", page: null })} className="font-semibold text-red-700 hover:underline">{overdue.length} facture{overdue.length > 1 ? "s" : ""} à relancer</Link> : "Aucun retard"}
          tone={overdue.length ? "red" : "green"} icon={<AlertTriangle size={18} />} />
      </div>

      <ViewTabs tabs={tabs} active={active} hrefFor={(key) => link({ s: key, page: null })} />

      <AutoFilter className="card mb-4 flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
        {active && <input type="hidden" name="s" value={active} />}
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Rechercher une facture</span>
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-600/50" />
          <input type="search" name="q" defaultValue={searchParams.q} placeholder="N° de facture, objet, client ou projet…" className="input pl-9" />
        </label>
        <span className="block sm:w-52">
          <select name="tri" defaultValue={sort === "recents" ? "" : sort} className="input" aria-label="Trier">
            {Object.entries(SORTS).map(([key, v]) => <option key={key} value={key === "recents" ? "" : key}>{v}</option>)}
          </select>
        </span>
        <FilterPending />
      </AutoFilter>

      {rows.length === 0 ? (
        <ListEmpty icon={<Receipt size={22} />} title={q || active ? "Aucune facture ne correspond" : "Aucune facture pour l'instant"}>
          {q || active ? <Link href="/factures" className="link">Voir toutes les factures</Link>
            : <span>Convertissez un devis accepté en facture en un clic, ou créez une facture directement.</span>}
        </ListEmpty>
      ) : (
        <ul className="card divide-y divide-navy-100 overflow-hidden">
          {rows.map((i) => {
            const cancelled = i.status === "annulee";
            const pct = i.total ? Math.min(100, Math.round((i.paid / i.total) * 100)) : 0;
            const bar = cancelled ? "bg-navy-200" : i.overdue ? "bg-red-500" : i.remaining === 0 ? "bg-emerald-500" : i.paid > 0 ? "bg-gold" : "bg-sky-500";
            return (
              <li key={i.id} className={`group relative flex flex-wrap items-center gap-x-5 gap-y-2 py-3.5 pl-5 pr-4 transition-colors hover:bg-navy-50/50 ${cancelled ? "opacity-60" : i.overdue ? "bg-red-50/40" : ""}`}>
                <span className={`absolute inset-y-0 left-0 w-1 ${bar}`} aria-hidden />
                <div className="flex min-w-0 flex-1 basis-72 items-center gap-3">
                  <Avatar name={i.clientName} color="#2C3E50" size={36} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/factures/${i.id}`} className="truncate font-bold text-navy after:absolute after:inset-0 after:content-[''] group-hover:underline">{i.clientName}</Link>
                      <PayBadge s={i.paymentStatus} overdue={i.overdue} />
                    </div>
                    <p className="truncate text-sm text-navy-600/75">
                      <span className="font-mono text-xs text-navy-600/60">{i.number}</span><span className="sm:hidden"> · {shortDate(i.issueDate, day)}</span> · {i.subject}{i.projectTitle ? ` · ${i.projectTitle}` : ""}
                    </p>
                  </div>
                </div>

                <span className="hidden w-28 text-sm text-navy-600/75 sm:block">{shortDate(i.issueDate, day)}</span>

                <div className="flex-1 pl-[48px] sm:w-48 sm:flex-none sm:pl-0">
                  <p className="flex items-baseline justify-between gap-2 text-sm tabular-nums">
                    <span className="font-bold text-navy">{fdj(i.total)}</span>
                    {!cancelled && <span className="text-xs text-navy-600/60">{pct} %</span>}
                  </p>
                  {!cancelled && (
                    <>
                      <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-navy-100" aria-hidden>
                        <span className={`block h-full rounded-full ${i.remaining === 0 ? "bg-emerald-500" : "bg-gold"}`} style={{ width: `${pct}%` }} />
                      </span>
                      <p className={`mt-1 text-xs tabular-nums ${i.remaining > 0 ? (i.overdue ? "font-bold text-red-700" : "font-semibold text-navy-700") : "text-emerald-700"}`}>
                        {i.remaining > 0 ? `Reste ${fdj(i.remaining)}` : "Soldée"}
                      </p>
                    </>
                  )}
                </div>

                <div className="ml-auto text-right sm:w-28">
                  {i.remaining > 0 && pay ? (
                    <Link href={`/factures/${i.id}#encaisser`} className="relative z-10 btn-gold btn-sm"><HandCoins size={14} /> Encaisser</Link>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Pager page={page} size={SIZE} total={list.length} hrefFor={(p) => link({ page: p > 1 ? p : null })} />
    </>
  );
}
