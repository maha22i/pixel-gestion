import Link from "next/link";
import { ExternalLink, Link2, Pin, Settings2, StickyNote, Users } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { domainOf, resourcesFor, type Resource } from "@/lib/resources";
import { PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";

/** Texte avec les adresses web rendues cliquables. */
function Linkified({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s<]+)/g);
  return (
    <>
      {parts.map((p, i) => /^https?:\/\//.test(p)
        ? <a key={i} href={p} target="_blank" rel="noopener noreferrer" className="break-all font-semibold text-sky-700 underline-offset-2 hover:underline">{p}</a>
        : <span key={i}>{p}</span>)}
    </>
  );
}

function LinkCard({ r }: { r: Resource }) {
  const host = domainOf(r.url);
  return (
    <a href={r.url ?? "#"} target="_blank" rel="noopener noreferrer"
      className="card group flex items-start gap-3 p-4 transition-colors hover:border-sky-300 hover:bg-sky-50/30">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sky-50 text-lg font-bold uppercase text-sky-700">{host.charAt(0) || <Link2 size={18} />}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 font-bold text-navy group-hover:underline">
          {r.pinned && <Pin size={13} className="shrink-0 text-gold-600" aria-label="Épinglé" />}
          <span className="truncate">{r.title}</span>
        </span>
        {r.body && <span className="mt-0.5 line-clamp-2 block text-sm text-navy-600/80">{r.body}</span>}
        <span className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-sky-700">{host} <ExternalLink size={11} /></span>
      </span>
    </a>
  );
}

function InfoCard({ r }: { r: Resource }) {
  return (
    <article className="card border-l-4 border-l-amber-400 p-4">
      <p className="flex items-center gap-1.5 font-bold text-navy">
        {r.pinned ? <Pin size={13} className="text-gold-600" aria-label="Épinglé" /> : <StickyNote size={14} className="text-amber-600" />}
        {r.title}
      </p>
      <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-navy-700"><Linkified text={r.body ?? ""} /></p>
    </article>
  );
}

function Block({ title, icon, items }: { title: string; icon: React.ReactNode; items: Resource[] }) {
  if (!items.length) return null;
  const links = items.filter((r) => r.kind === "lien");
  const infos = items.filter((r) => r.kind === "info");
  return (
    <section>
      <h2 className="mb-3 flex items-center gap-2 font-bold text-navy">{icon} {title} <span className="text-sm font-normal text-navy-600/60">· {items.length}</span></h2>
      {infos.length > 0 && <div className="mb-3 grid gap-3 lg:grid-cols-2">{infos.map((r) => <InfoCard key={r.id} r={r} />)}</div>}
      {links.length > 0 && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{links.map((r) => <LinkCard key={r.id} r={r} />)}</div>}
    </section>
  );
}

export default async function MyLinksPage() {
  const user = await requireUser();
  const { mine, team } = await resourcesFor(user.id);
  const admin = user.role === "admin";
  return (
    <>
      <PageHeader
        title="Liens & infos"
        subtitle="Les documents, outils et informations préparés pour vous."
        actions={admin ? <Link href={`/utilisateurs?ressources=${user.id}`} className="btn-ghost"><Settings2 size={16} /> Gérer</Link> : undefined}
      />
      {mine.length + team.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 px-6 py-14 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-sky-50 text-sky-700"><Link2 size={22} /></span>
          <p className="font-bold text-navy">Rien pour l'instant</p>
          <p className="max-w-md text-sm text-navy-600/75">
            {admin ? "Ajoutez des liens ou des informations depuis Utilisateurs & droits, pour une personne ou pour toute l'équipe."
              : "Les liens et informations que l'administrateur partage avec vous apparaîtront ici."}
          </p>
          {admin && <Link href="/utilisateurs?ressources=equipe" className="btn-gold">Ajouter pour toute l'équipe</Link>}
        </div>
      ) : (
        <div className="space-y-8">
          <Block title="Pour vous" icon={<Link2 size={17} className="text-sky-700" />} items={mine} />
          <Block title="Pour toute l'équipe" icon={<Users size={17} className="text-sky-700" />} items={team} />
        </div>
      )}
    </>
  );
}
