import Link from "next/link";
import { asc, desc } from "drizzle-orm";
import { BellRing, CalendarRange, FilePen, FileSignature, Library, Plus, RefreshCw, Wallet } from "lucide-react";
import { db, schema } from "@/db";
import { requirePerm, can } from "@/lib/auth";
import { dateFr, fdj } from "@/lib/format";
import { Avatar, PageHeader, Empty, Stat } from "@/components/ui";
import { ListEmpty, Pager, ViewTabs, linker, pageOf, shortDate } from "@/components/listing";
import { CONTRACT_STATUS, displayStatus, endingSoon, type ContractStatus } from "@/lib/contractModel";
import { Status } from "./Status";
import { ContractFilters } from "./ContractFilters";
import { ensureContractSeeds } from "@/lib/contractData";
import { renewContract } from "./actions";

function elapsed(start: string | null, end: string | null, today: string) {
  if (!start || !end || end <= start) return null;
  const a = Date.parse(start), b = Date.parse(end), t = Date.parse(today);
  return Math.max(0, Math.min(100, Math.round(((t - a) / (b - a)) * 100)));
}

export default async function ContractsPage({ searchParams }: { searchParams: { q?: string; s?: string; client?: string; page?: string } }) {
  const user = await requirePerm("contrats");
  const write = can(user, "contrats", "write");
  await ensureContractSeeds();
  const q = (searchParams.q ?? "").trim().toLowerCase();
  const st = searchParams.s ?? "";
  const client = searchParams.client ?? "";
  const today = new Date().toISOString().slice(0, 10);
  const [rows, clients] = await Promise.all([
    db.select().from(schema.contracts).orderBy(desc(schema.contracts.createdAt), desc(schema.contracts.id)),
    db.select({ id: schema.clients.id, name: schema.clients.name }).from(schema.clients).orderBy(asc(schema.clients.name)),
  ]);
  const withStatus = rows.map((c) => ({ ...c, shown: displayStatus(c, today) }));
  const scoped = withStatus.filter((c) => {
    const blob = `${c.number ?? ""} ${c.clientName} ${c.clientAcronym} ${c.title} ${c.templateName ?? ""}`.toLowerCase();
    return (!q || blob.includes(q)) && (!client || String(c.clientId) === client);
  });
  const filtered = scoped.filter((c) => !st || c.shown === st);
  const counts = Object.fromEntries(Object.keys(CONTRACT_STATUS).map((k) => [k, scoped.filter((c) => c.shown === k).length])) as Record<ContractStatus, number>;
  const soon = withStatus.filter((c) => endingSoon(c, today));
  const active = withStatus.filter((c) => c.shown === "en_cours" || c.shown === "signe");
  const toSign = withStatus.filter((c) => c.shown === "brouillon" || c.shown === "envoye");
  const monthly = active.filter((c) => c.amountMode === "monthly").reduce((n, c) => n + c.monthlyAmount, 0);
  const link = linker("/contrats", searchParams);
  const SIZE = 40;
  const page = pageOf(searchParams.page, filtered.length, SIZE);
  const shown = filtered.slice((page - 1) * SIZE, page * SIZE);
  const BAR: Record<string, string> = { brouillon: "bg-navy-200", envoye: "bg-sky-500", signe: "bg-navy", en_cours: "bg-emerald-500", termine: "bg-gold", resilie: "bg-red-400" };

  return (
    <>
      <PageHeader
        title="Contrats"
        subtitle="Contrats clients, de la rédaction à la signature et au renouvellement."
        actions={write && (
          <>
            <Link href="/contrats/modeles" className="btn-violet"><Library size={16} /> Modèles</Link>
            <Link href="/contrats/nouveau" className="btn-gold"><Plus size={16} /> Nouveau contrat</Link>
          </>
        )}
      />

      {rows.length === 0 ? (
        <div className="card">
          <Empty title="Aucun contrat pour l’instant">
            Partez d’un modèle prêt à l’emploi : client, prestations, durée et montant se remplissent en quelques minutes.
          </Empty>
          {write && (
            <div className="-mt-6 flex flex-wrap justify-center gap-2 px-6 pb-12">
              <Link href="/contrats/nouveau" className="btn-primary"><Plus size={16} /> Créer votre premier contrat</Link>
              <Link href="/contrats/modeles" className="btn-ghost">Voir les modèles</Link>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            <Stat label="En cours" value={active.length} tone="green" icon={<FileSignature size={18} />} hint="signés et actifs" />
            <Stat label="Mensuel actif" value={fdj(monthly)} tone="navy" icon={<Wallet size={18} />} hint="forfaits mensuels en cours" />
            <Stat label="À faire signer" value={toSign.length} tone="blue" icon={<FilePen size={18} />} hint="brouillons et envoyés" />
            <Stat label="À renouveler" value={soon.length} tone={soon.length ? "gold" : "navy"} icon={<BellRing size={18} />} hint="fin dans moins de 30 jours" />
          </div>

          {soon.length > 0 && (
            <div className="mb-5 rounded-2xl border border-gold/40 bg-gold/10 px-4 py-3">
              <p className="flex items-center gap-2 font-bold text-navy"><BellRing size={16} className="text-amber-700" /> À renouveler — fin dans moins de 30 jours</p>
              <ul className="mt-2 divide-y divide-gold/20">
                {soon.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                    <Link href={`/contrats/${c.id}`} className="link">{c.number}</Link>
                    <span className="font-bold">{c.clientName}</span>
                    <span className="text-navy-600/80">fin le {dateFr(c.endDate)}</span>
                    {write && (
                      <form action={renewContract.bind(null, c.id)} className="ml-auto">
                        <button className="btn-gold btn-sm"><RefreshCw size={13} /> Renouveler</button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <ViewTabs
            tabs={[{ key: "", label: "Tous", n: scoped.length }, ...(Object.entries(CONTRACT_STATUS) as [ContractStatus, string][]).map(([k, v]) => ({ key: k, label: v, n: counts[k] }))]}
            active={st}
            hrefFor={(k) => link({ s: k, page: null })}
          />
          <div className="card mb-4 p-3"><ContractFilters clients={clients} /></div>

          {shown.length === 0 ? (
            <ListEmpty icon={<FileSignature size={22} />} title="Aucun contrat ne correspond">
              <Link href="/contrats" className="link">Effacer les filtres</Link>
            </ListEmpty>
          ) : (
            <ul className="card divide-y divide-navy-100 overflow-hidden">
              {shown.map((c) => {
                const pct = c.shown === "en_cours" ? elapsed(c.startDate, c.endDate, today) : null;
                const soonEnd = endingSoon(c, today);
                return (
                  <li key={c.id} className={`group relative flex flex-wrap items-center gap-x-5 gap-y-2 py-3.5 pl-5 pr-4 transition-colors hover:bg-navy-50/50 ${soonEnd ? "bg-gold-50/40" : ""}`}>
                    <span className={`absolute inset-y-0 left-0 w-1 ${BAR[c.shown] ?? "bg-navy-200"}`} aria-hidden />
                    <div className="flex min-w-0 flex-1 basis-72 items-center gap-3">
                      <Avatar name={c.clientName || "?"} color="#2C3E50" size={36} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link href={`/contrats/${c.id}`} className="truncate font-bold text-navy after:absolute after:inset-0 after:content-[''] group-hover:underline">{c.clientName || "Client à définir"}</Link>
                          <Status s={c.shown} />
                        </div>
                        <p className="truncate text-sm text-navy-600/75">
                          <span className="font-mono text-xs text-navy-600/60">{c.number ?? "Brouillon"}</span> · {c.title.replaceAll("\n", " ") || c.templateName || "Contrat"}
                        </p>
                      </div>
                    </div>
                    <div className="w-56 text-sm">
                      {c.startDate || c.endDate ? (
                        <p className="flex items-center gap-1.5 text-navy-700"><CalendarRange size={13} className="text-navy-600/50" /> {shortDate(c.startDate, today)} → {shortDate(c.endDate, today)}</p>
                      ) : <p className="text-navy-600/50">Période à définir</p>}
                      {pct !== null && (
                        <span className="mt-1.5 flex items-center gap-2" title={`${pct} % écoulé`}>
                          <span className="block h-1.5 flex-1 overflow-hidden rounded-full bg-navy-100"><span className="block h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} /></span>
                          <span className="text-xs tabular-nums text-navy-600/60">{pct} %</span>
                        </span>
                      )}
                      {soonEnd && <p className="mt-0.5 text-xs font-bold text-amber-800">Fin dans moins de 30 jours</p>}
                    </div>
                    <div className="ml-auto text-right">
                      <p className="text-base font-bold tabular-nums text-navy">{fdj(c.totalAmount)}</p>
                      {c.amountMode === "monthly" && c.monthlyAmount > 0 && <p className="text-xs text-navy-600/70">{fdj(c.monthlyAmount)} / mois</p>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <Pager page={page} size={SIZE} total={filtered.length} hrefFor={(p) => link({ page: p > 1 ? p : null })} />
        </>
      )}
    </>
  );
}
