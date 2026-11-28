"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  ArrowLeft, ArrowRight, Building2, CalendarRange, Check, ClipboardCheck, Flag, FolderKanban, Heart, Landmark, LoaderCircle, Lock, Plus, Search, UserRound, Users, X,
} from "lucide-react";
import { Avatar } from "@/components/ui";

type Client = { id: number; name: string };
type EventType = { id: number; name: string; active: boolean; priceDjibouti?: number; priceRegions?: number };
type Person = { id: number; name: string; jobTitle?: string | null; color?: string | null };

const TYPES = [
  { key: "mariage", label: "Mariage", hint: "Événements, cérémonies", icon: Heart },
  { key: "prive", label: "Entreprise privée", hint: "Spot, film, reportage…", icon: Building2 },
  { key: "public", label: "Public / institutionnel", hint: "Ministère, organisme…", icon: Landmark },
] as const;
const PRIORITIES = [
  { key: "basse", label: "Basse" },
  { key: "normale", label: "Normale" },
  { key: "haute", label: "Haute" },
  { key: "urgente", label: "Urgente" },
] as const;

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const fr = (iso: string) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "");

function Create() {
  const { pending } = useFormStatus();
  return (
    <button className="btn-gold" disabled={pending}>
      {pending ? <LoaderCircle size={16} className="animate-spin" /> : <Check size={16} />} Créer le projet
    </button>
  );
}

/** Création d'un projet en étapes, dans une fenêtre. Le projet démarre « En cours ». */
export function ProjectWizard({
  action, closeHref, clients, eventTypes, categories, people, me, isAdmin, canCreateClient, initial, error,
}: {
  action: (fd: FormData) => void;
  closeHref: string;
  clients: Client[];
  eventTypes: EventType[];
  categories: { id: number; name: string }[];
  people: Person[];
  me: number;
  isAdmin: boolean;
  canCreateClient: boolean;
  initial: { clientId: number | null; type: string; nature: "client" | "interne" };
  error?: string;
}) {
  const [title, setTitle] = useState("");
  const [nature, setNature] = useState(initial.nature);
  const [type, setType] = useState(initial.type in { mariage: 1, prive: 1, public: 1 } ? initial.type : "mariage");
  const [clientId, setClientId] = useState(initial.clientId ? String(initial.clientId) : "");
  const [newClient, setNewClient] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [clientQ, setClientQ] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [events, setEvents] = useState<Record<number, string | false>>({});
  const [priority, setPriority] = useState("normale");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [location, setLocation] = useState("");
  const [members, setMembers] = useState<number[]>(isAdmin ? [] : [me]);
  const [notes, setNotes] = useState("");
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(0);
  const [stepError, setStepError] = useState<string | null>(null);

  const mariage = nature === "client" && type === "mariage";
  const steps = useMemo(() => [
    { key: "projet", label: "Projet", icon: FolderKanban },
    { key: "client", label: nature === "client" ? "Client" : "Catégorie", icon: nature === "client" ? UserRound : Lock },
    ...(mariage ? [{ key: "evenements", label: "Événements", icon: Heart }] : []),
    { key: "planning", label: "Planning", icon: CalendarRange },
    { key: "equipe", label: "Équipe", icon: Users },
    { key: "recap", label: "Vérification", icon: ClipboardCheck },
  ], [nature, mariage]);
  const cur = steps[Math.min(step, steps.length - 1)].key;
  const last = step >= steps.length - 1;

  const clientList = useMemo(() => {
    const t = norm(clientQ.trim());
    return (t ? clients.filter((c) => norm(c.name).includes(t)) : clients).slice(0, 80);
  }, [clients, clientQ]);
  const client = clients.find((c) => String(c.id) === clientId);
  const visibleEvents = eventTypes.filter((e) => e.active);
  const chosenEvents = visibleEvents.filter((e) => events[e.id] !== undefined && events[e.id] !== false);

  function check(key: string): string | null {
    if (key === "projet" && !title.trim()) return "Donnez un nom au projet.";
    if (key === "client" && nature === "client") {
      if (newClient ? !newName.trim() : !clientId) return newClient ? "Indiquez le nom du nouveau client." : "Choisissez le client, ou créez-en un.";
    }
    if (key === "planning" && start && end && end < start) return "La date de fin doit être après la date de début.";
    return null;
  }
  const go = (to: number) => {
    if (to > step) {
      for (let i = step; i < to; i++) {
        const err = check(steps[i].key);
        if (err) { setStep(i); setStepError(err); return; }
      }
    }
    setStepError(null);
    setStep(to);
    setReached((r) => Math.max(r, to));
  };

  const toggleMember = (id: number) => {
    if (!isAdmin && id === me) return;
    setMembers((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));
  };

  const show = (k: string) => (cur === k ? "" : "hidden");

  return (
    <form
      action={action}
      noValidate
      onKeyDown={(e) => {
        if (e.key === "Enter" && !last && (e.target as HTMLElement).tagName === "INPUT") { e.preventDefault(); go(step + 1); }
      }}
      onSubmit={(e) => {
        const bad = steps.findIndex((s) => check(s.key));
        if (bad >= 0) { e.preventDefault(); setStep(bad); setStepError(check(steps[bad].key)); }
      }}
    >
      {/* Valeurs envoyées (les champs visibles changent d'une étape à l'autre). */}
      <input type="hidden" name="status" value="en_cours" />
      <input type="hidden" name="title" value={title} />
      <input type="hidden" name="nature" value={nature} />
      {nature === "client" && <input type="hidden" name="type" value={type} />}
      {nature === "client" && !newClient && <input type="hidden" name="clientId" value={clientId} />}
      {nature === "client" && newClient && <><input type="hidden" name="newClientName" value={newName} /><input type="hidden" name="newClientPhone" value={newPhone} /></>}
      {nature === "interne" && <input type="hidden" name="categoryId" value={categoryId} />}
      {mariage && chosenEvents.map((e) => (
        <span key={e.id}><input type="hidden" name="eventTypeIds" value={e.id} /><input type="hidden" name={`eventDate_${e.id}`} value={String(events[e.id] || "")} /></span>
      ))}
      <input type="hidden" name="priority" value={priority} />
      <input type="hidden" name="startDate" value={start} />
      <input type="hidden" name="endDate" value={end} />
      <input type="hidden" name="location" value={location} />
      {members.map((id) => <input key={id} type="hidden" name="memberIds" value={id} />)}
      <input type="hidden" name="notes" value={notes} />

      <div className="sticky top-0 z-10 border-b border-navy-100 bg-white px-5 pb-4 pt-4 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-navy-50 text-navy"><FolderKanban size={20} /></span>
            <div className="min-w-0">
              <h2 id="project-modal-title" className="truncate text-lg font-bold text-navy">{title.trim() || "Nouveau projet"}</h2>
              <p className="truncate text-sm text-navy-600/70">Étape {step + 1} sur {steps.length} · {steps[step].label}</p>
            </div>
          </div>
          <Link href={closeHref} scroll={false} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-navy-600 hover:bg-navy-50" aria-label="Fermer"><X size={18} /></Link>
        </div>
        <ol className="mt-4 flex gap-1.5" aria-label="Étapes">
          {steps.map((s, i) => {
            const Icon = s.icon;
            const done = i < step;
            return (
              <li key={s.key} className="min-w-0 flex-1">
                <button type="button" onClick={() => (i <= reached ? go(i) : go(i))} title={s.label}
                  className={`flex w-full items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-semibold transition sm:justify-start ${i === step ? "border-navy bg-navy text-white" : done ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-navy-100 text-navy-600/60 hover:bg-navy-50/60"}`}>
                  <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${i === step ? "bg-white/20" : done ? "bg-emerald-500 text-white" : "bg-navy-50"}`}>
                    {done ? <Check size={12} strokeWidth={3} /> : <Icon size={12} />}
                  </span>
                  <span className="hidden truncate sm:inline">{s.label}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="min-h-[320px] p-5 sm:p-6">
        {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p>}

        {/* 1. Projet */}
        <section className={show("projet")}>
          <label className="block">
            <span className="label">Nom du projet</span>
            <input className="input h-12 text-[16px] font-bold" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus placeholder="ex. Mariage Ahmed & Fatouma, Spot Ramadan…" />
          </label>
          <p className="label mt-5">C'est un projet…</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {([["client", "Pour un client", "Facturé : devis, contrat, factures.", Users], ["interne", "Interne", "Contenu Pixel Nomade, non facturé.", Lock]] as const).map(([k, label, hint, Icon]) => (
              <button key={k} type="button" onClick={() => setNature(k)} aria-pressed={nature === k}
                className={`flex items-start gap-3 rounded-xl border p-4 text-left transition ${nature === k ? "border-navy bg-navy-50/80 ring-1 ring-navy" : "border-navy-100 hover:bg-navy-50/50"}`}>
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${nature === k ? "bg-navy text-white" : "bg-navy-50 text-navy-600"}`}><Icon size={18} /></span>
                <span><span className="block font-bold text-navy">{label}</span><span className="mt-0.5 block text-sm text-navy-600/70">{hint}</span></span>
              </button>
            ))}
          </div>
        </section>

        {/* 2. Client ou catégorie */}
        <section className={show("client")}>
          {nature === "client" ? (
            <div className="space-y-5">
              <div>
                <p className="label">Type de projet</p>
                <div className="grid gap-2 sm:grid-cols-3">
                  {TYPES.map((t) => {
                    const Icon = t.icon;
                    return (
                      <button key={t.key} type="button" onClick={() => setType(t.key)} aria-pressed={type === t.key}
                        className={`rounded-xl border p-3 text-left transition ${type === t.key ? "border-navy bg-navy-50/80 ring-1 ring-navy" : "border-navy-100 hover:bg-navy-50/50"}`}>
                        <span className="flex items-center gap-2 text-sm font-bold text-navy"><Icon size={15} className={type === t.key ? "text-gold-600" : "text-navy-600/60"} /> {t.label}</span>
                        <span className="mt-0.5 block text-xs text-navy-600/65">{t.hint}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <p className="label mb-0">Client</p>
                  {canCreateClient && (
                    <button type="button" onClick={() => { setNewClient(!newClient); setStepError(null); }} className="text-sm font-semibold text-navy underline-offset-2 hover:underline">
                      {newClient ? "Choisir un client existant" : <span className="inline-flex items-center gap-1"><Plus size={14} /> Nouveau client</span>}
                    </button>
                  )}
                </div>
                {newClient ? (
                  <div className="grid gap-3 rounded-xl border border-gold/50 bg-gold-50/40 p-4 sm:grid-cols-2">
                    <label className="block"><span className="label">Nom du client</span><input className="input" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Nom, entreprise ou organisme" /></label>
                    <label className="block"><span className="label">Téléphone <span className="font-normal text-navy-600/60">(facultatif)</span></span><input className="input" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="77 00 00 00" /></label>
                    <p className="text-xs text-navy-600/70 sm:col-span-2">La fiche client sera créée avec le projet. Vous pourrez la compléter (NIF, adresse…) ensuite.</p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-navy-100">
                    <label className="relative block border-b border-navy-100 p-2">
                      <Search size={15} className="absolute left-5 top-1/2 -translate-y-1/2 text-navy-600/50" />
                      <input className="input pl-9" value={clientQ} onChange={(e) => setClientQ(e.target.value)} placeholder={`Chercher parmi ${clients.length} client${clients.length > 1 ? "s" : ""}…`} />
                    </label>
                    <ul className="max-h-56 overflow-y-auto py-1" role="listbox" aria-label="Clients">
                      {clientList.map((c) => {
                        const on = String(c.id) === clientId;
                        return (
                          <li key={c.id} role="option" aria-selected={on}>
                            <button type="button" onClick={() => { setClientId(String(c.id)); setStepError(null); }}
                              className={`flex w-full items-center gap-3 px-3 py-2 text-left text-sm transition ${on ? "bg-navy-50 font-bold text-navy" : "text-navy-800 hover:bg-navy-50/60"}`}>
                              <Avatar name={c.name} color={on ? "#2C3E50" : "#8a97a6"} size={28} />
                              <span className="min-w-0 flex-1 truncate">{c.name}</span>
                              {on && <Check size={16} className="text-emerald-600" />}
                            </button>
                          </li>
                        );
                      })}
                      {clientList.length === 0 && (
                        <li className="px-3 py-5 text-center text-sm text-navy-600/60">
                          Aucun client trouvé.{canCreateClient && <> <button type="button" className="font-semibold text-navy underline" onClick={() => { setNewClient(true); setNewName(clientQ); }}>Créer « {clientQ} »</button></>}
                        </li>
                      )}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div>
              <p className="label">Catégorie interne <span className="font-normal text-navy-600/60">(facultatif)</span></p>
              <div className="grid gap-2 sm:grid-cols-2">
                {[{ id: 0, name: "Sans catégorie" }, ...categories].map((c) => {
                  const on = categoryId === (c.id ? String(c.id) : "");
                  return (
                    <button key={c.id} type="button" onClick={() => setCategoryId(c.id ? String(c.id) : "")} aria-pressed={on}
                      className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left text-sm font-semibold transition ${on ? "border-navy bg-navy-50/80 text-navy ring-1 ring-navy" : "border-navy-100 text-navy-700 hover:bg-navy-50/50"}`}>
                      {c.name} {on && <Check size={15} className="text-emerald-600" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* 3. Événements du mariage */}
        {mariage && (
          <section className={show("evenements")}>
            <p className="mb-3 text-sm text-navy-600/80">Cochez les événements couverts. Le devis reprendra leur tarif. La date est facultative.</p>
            {visibleEvents.length === 0 ? (
              <p className="text-sm">Aucun type d'événement. <Link href="/catalogue/evenements" className="link">Les ajouter dans le catalogue</Link>.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {visibleEvents.map((e) => {
                  const on = events[e.id] !== undefined && events[e.id] !== false;
                  return (
                    <div key={e.id} className={`rounded-xl border p-3 transition ${on ? "border-gold bg-gold-50/50" : "border-navy-100"}`}>
                      <button type="button" onClick={() => setEvents({ ...events, [e.id]: on ? false : "" })} className="flex w-full items-center gap-3 text-left">
                        <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border ${on ? "border-gold-600 bg-gold text-navy-900" : "border-navy-200"}`}>{on && <Check size={13} strokeWidth={3} />}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-bold text-navy">{e.name}</span>
                          <span className="block text-xs text-navy-600/65">{(e.priceDjibouti ?? 0).toLocaleString("fr-FR")} FDJ Djibouti · {(e.priceRegions ?? 0).toLocaleString("fr-FR")} FDJ régions</span>
                        </span>
                      </button>
                      {on && <input type="date" className="input mt-2 h-9" aria-label={`Date — ${e.name}`} value={String(events[e.id] || "")} onChange={(ev) => setEvents({ ...events, [e.id]: ev.target.value })} />}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* 4. Planning */}
        <section className={show("planning")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="label">Début</span><input type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} /></label>
            <label className="block"><span className="label">Fin / livraison</span><input type="date" className="input" min={start || undefined} value={end} onChange={(e) => setEnd(e.target.value)} /></label>
            <label className="block sm:col-span-2"><span className="label">Lieu <span className="font-normal text-navy-600/60">(facultatif)</span></span><input className="input" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Djibouti-ville, Tadjourah…" /></label>
          </div>
          <p className="label mt-5">Priorité</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PRIORITIES.map((p) => (
              <button key={p.key} type="button" onClick={() => setPriority(p.key)} aria-pressed={priority === p.key}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold transition ${priority === p.key
                  ? p.key === "urgente" ? "border-red-600 bg-red-600 text-white" : p.key === "haute" ? "border-amber-500 bg-amber-500 text-white" : "border-navy bg-navy text-white"
                  : "border-navy-100 text-navy-600 hover:bg-navy-50/60"}`}>
                {(p.key === "haute" || p.key === "urgente") && <Flag size={13} />} {p.label}
              </button>
            ))}
          </div>
        </section>

        {/* 5. Équipe */}
        <section className={show("equipe")}>
          <p className="mb-3 text-sm text-navy-600/80">Seules ces personnes, et l'administrateur, voient le projet et ses tâches. Vous pourrez en ajouter plus tard.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {people.map((u) => {
              const on = members.includes(u.id);
              const locked = !isAdmin && u.id === me;
              return (
                <button key={u.id} type="button" onClick={() => toggleMember(u.id)} aria-pressed={on} disabled={locked}
                  className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition disabled:cursor-default ${on ? "border-navy bg-navy-50/70 ring-1 ring-navy" : "border-navy-100 hover:bg-navy-50/50"}`}>
                  <Avatar name={u.name} color={u.color} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-navy">{u.name}{u.id === me && <span className="font-normal text-navy-600/60"> (vous)</span>}</span>
                    {u.jobTitle && <span className="block truncate text-xs text-navy-600/60">{u.jobTitle}</span>}
                  </span>
                  <span className={`grid h-5 w-5 place-items-center rounded-md border ${on ? "border-navy bg-navy text-white" : "border-navy-200"}`}>{on && <Check size={13} strokeWidth={3} />}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 6. Vérification */}
        <section className={show("recap")}>
          <dl className="divide-y divide-navy-100 rounded-xl border border-navy-100 text-sm">
            {([
              ["Projet", title || "—", 0],
              [nature === "client" ? "Client" : "Catégorie", nature === "client" ? (newClient ? `${newName} (nouveau client)` : client?.name ?? "—") : categories.find((c) => String(c.id) === categoryId)?.name ?? "Sans catégorie", 1],
              ...(nature === "client" ? [["Type", TYPES.find((t) => t.key === type)?.label ?? "", 1] as const] : []),
              ...(mariage ? [["Événements", chosenEvents.map((e) => e.name + (events[e.id] ? ` (${fr(String(events[e.id]))})` : "")).join(", ") || "Aucun", steps.findIndex((s) => s.key === "evenements")] as const] : []),
              ["Dates", start || end ? `${start ? fr(start) : "?"} → ${end ? fr(end) : "?"}` : "Non définies", steps.findIndex((s) => s.key === "planning")],
              ["Priorité", PRIORITIES.find((p) => p.key === priority)?.label ?? "", steps.findIndex((s) => s.key === "planning")],
              ["Équipe", members.length ? people.filter((p) => members.includes(p.id)).map((p) => p.name).join(", ") : "Personne pour l'instant", steps.findIndex((s) => s.key === "equipe")],
              ["Statut", "En cours", -1],
            ] as const).map(([k, v, to]) => (
              <div key={k} className="flex items-start justify-between gap-3 px-4 py-2.5">
                <dt className="w-28 shrink-0 text-navy-600/70">{k}</dt>
                <dd className="min-w-0 flex-1 font-semibold text-navy">{v}</dd>
                {to >= 0 && <button type="button" onClick={() => go(to)} className="shrink-0 text-xs font-semibold text-navy-600 underline-offset-2 hover:underline">Modifier</button>}
              </div>
            ))}
          </dl>
          <label className="mt-4 block"><span className="label">Notes internes <span className="font-normal text-navy-600/60">(facultatif)</span></span>
            <textarea className="input min-h-[72px] py-2" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ce que l'équipe doit savoir…" />
          </label>
        </section>

        {stepError && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{stepError}</p>}
      </div>

      <div className="sticky bottom-0 flex items-center justify-between gap-2 border-t border-navy-100 bg-[#f7f8fa] px-5 py-4 sm:px-6">
        {step > 0
          ? <button type="button" className="btn-ghost" onClick={() => go(step - 1)}><ArrowLeft size={16} /> Précédent</button>
          : <Link href={closeHref} scroll={false} className="btn-ghost">Annuler</Link>}
        {last ? <Create /> : <button type="button" className="btn-primary" onClick={() => go(step + 1)}>Suivant <ArrowRight size={16} /></button>}
      </div>
    </form>
  );
}
