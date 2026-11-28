"use client";
import Link from "next/link";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Check, ExternalLink, Link2, LoaderCircle, Pencil, Pin, PinOff, Plus, StickyNote, Trash2, Users, X } from "lucide-react";

type Item = { id: number; kind: string; title: string; url: string | null; body: string | null; pinned: boolean };

function Save({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <button className="btn-primary" disabled={pending}>{pending ? <LoaderCircle size={16} className="animate-spin" /> : <Check size={16} />} {label}</button>;
}

const domain = (url: string | null) => {
  if (!url) return "";
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
};

/** Fenêtre « Liens & infos » : ce que l'administrateur met à disposition d'une personne ou de toute l'équipe. */
export function ResourcesModal({
  target, name, items, editing, teamCount, error, ok, save, remove, pin,
}: {
  /** Identifiant de la personne, ou « equipe ». */
  target: string;
  name: string | null;
  items: Item[];
  editing: Item | null;
  teamCount: number;
  error?: string;
  ok?: string;
  save: (fd: FormData) => void;
  remove: Record<number, (fd: FormData) => void>;
  pin: Record<number, (fd: FormData) => void>;
}) {
  const base = `/utilisateurs?ressources=${target}`;
  const team = target === "equipe";

  return (
    <div>
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-navy-100 bg-white px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700">{team ? <Users size={20} /> : <Link2 size={20} />}</span>
          <div className="min-w-0">
            <h2 id="res-modal-title" className="truncate text-lg font-bold text-navy">{team ? "Liens & infos pour toute l'équipe" : `Liens & infos de ${name}`}</h2>
            <p className="truncate text-sm text-navy-600/70">{team ? "Visibles par tout le monde" : "Visibles seulement par cette personne"}, dans « Mon espace ».</p>
          </div>
        </div>
        <Link href="/utilisateurs" scroll={false} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-navy-600 hover:bg-navy-50" aria-label="Fermer"><X size={18} /></Link>
      </div>

      <div className="space-y-5 p-5 sm:p-6">
        {ok && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">{ok}</p>}

        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-navy-200 px-4 py-6 text-center text-sm text-navy-600/70">
            Rien pour l'instant. Ajoutez un lien (dossier Drive, procédure, outil…) ou une information utile.
          </p>
        ) : (
          <ul className="divide-y divide-navy-100 rounded-xl border border-navy-100">
            {items.map((r) => (
              <li key={r.id} className={`flex items-start gap-3 px-3 py-2.5 ${editing?.id === r.id ? "bg-gold-50/60" : ""}`}>
                <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg ${r.kind === "info" ? "bg-amber-50 text-amber-700" : "bg-sky-50 text-sky-700"}`}>
                  {r.kind === "info" ? <StickyNote size={15} /> : <Link2 size={15} />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-navy">
                    {r.pinned && <Pin size={12} className="shrink-0 text-gold-600" aria-label="Épinglé" />}{r.title}
                  </p>
                  {r.kind === "lien"
                    ? <a href={r.url ?? "#"} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 truncate text-xs text-sky-700 hover:underline">{domain(r.url)} <ExternalLink size={11} /></a>
                    : <p className="line-clamp-2 whitespace-pre-line text-xs text-navy-600/75">{r.body}</p>}
                </div>
                <span className="flex shrink-0 items-center gap-1">
                  <form action={pin[r.id]}>
                    <button className="grid h-8 w-8 place-items-center rounded-lg text-navy-600 hover:bg-navy-50" title={r.pinned ? "Désépingler" : "Épingler en haut"} aria-label={r.pinned ? `Désépingler ${r.title}` : `Épingler ${r.title}`}>
                      {r.pinned ? <PinOff size={15} /> : <Pin size={15} />}
                    </button>
                  </form>
                  <Link href={`${base}&lien=${r.id}`} scroll={false} className="grid h-8 w-8 place-items-center rounded-lg text-navy-600 hover:bg-navy-50" title="Modifier" aria-label={`Modifier ${r.title}`}><Pencil size={14} /></Link>
                  <form action={remove[r.id]}>
                    <button className="grid h-8 w-8 place-items-center rounded-lg text-red-600 hover:bg-red-50" title="Supprimer" aria-label={`Supprimer ${r.title}`}
                      onClick={(e) => { if (!window.confirm(`Supprimer « ${r.title} » ?`)) e.preventDefault(); }}>
                      <Trash2 size={14} />
                    </button>
                  </form>
                </span>
              </li>
            ))}
          </ul>
        )}

        <ResourceForm key={editing?.id ?? "new"} save={save} target={target} editing={editing} error={error} base={base} />

        {!team && (
          <p className="text-xs text-navy-600/70">
            {teamCount > 0 ? `${teamCount} lien${teamCount > 1 ? "s" : ""} ou info${teamCount > 1 ? "s" : ""} pour toute l'équipe ${teamCount > 1 ? "sont aussi visibles" : "est aussi visible"}. ` : ""}
            <Link href="/utilisateurs?ressources=equipe" scroll={false} className="font-semibold text-navy underline-offset-2 hover:underline">Gérer les liens de toute l'équipe</Link>
          </p>
        )}
      </div>
    </div>
  );
}

/** Formulaire d'ajout ou de modification ; remonté pour chaque élément afin de repartir de ses valeurs. */
function ResourceForm({ save, target, editing, error, base }: { save: (fd: FormData) => void; target: string; editing: Item | null; error?: string; base: string }) {
  const [kind, setKind] = useState(editing?.kind === "info" ? "info" : "lien");
  return (
    <form action={save} className="rounded-xl border border-navy-100 bg-navy-50/30 p-4">
      <input type="hidden" name="target" value={target} />
      {editing && <input type="hidden" name="id" value={editing.id} />}
      <input type="hidden" name="kind" value={kind} />
      <p className="mb-3 flex items-center gap-2 text-sm font-bold text-navy">
        {editing ? <><Pencil size={14} /> Modifier « {editing.title} »</> : <><Plus size={15} /> Ajouter</>}
      </p>
      <div className="mb-3 flex rounded-lg bg-white p-1 ring-1 ring-navy-100" role="radiogroup" aria-label="Type">
        {([["lien", "Lien", Link2], ["info", "Information", StickyNote]] as const).map(([k, label, Icon]) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold transition ${kind === k ? "bg-navy text-white" : "text-navy-600/75 hover:text-navy"}`}>
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>
      <div className="grid gap-3">
        <label className="block"><span className="label">Titre</span>
          <input name="title" className="input" required defaultValue={editing?.title ?? ""} placeholder={kind === "lien" ? "Dossier Drive des tournages" : "Code du Wi-Fi du studio"} />
        </label>
        {kind === "lien" && (
          <label className="block"><span className="label">Adresse du lien</span>
            <input name="url" className="input" required defaultValue={editing?.url ?? ""} placeholder="drive.google.com/…" inputMode="url" />
          </label>
        )}
        <label className="block"><span className="label">{kind === "lien" ? <>Description <span className="font-normal text-navy-600/60">(facultatif)</span></> : "Texte"}</span>
          <textarea name="body" className="input min-h-[80px] py-2" rows={3} required={kind === "info"} defaultValue={editing?.body ?? ""}
            placeholder={kind === "lien" ? "À quoi sert ce lien" : "L'information à transmettre"} />
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-navy-700">
          <input type="checkbox" name="pinned" defaultChecked={editing?.pinned ?? false} className="h-4 w-4 accent-[#2C3E50]" />
          Épingler en haut (affiché aussi dans « Ma journée »)
        </label>
      </div>
      {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p>}
      <div className="mt-4 flex justify-end gap-2">
        {editing && <Link href={base} scroll={false} className="btn-ghost">Annuler</Link>}
        <Save label={editing ? "Enregistrer" : "Ajouter"} />
      </div>
    </form>
  );
}
