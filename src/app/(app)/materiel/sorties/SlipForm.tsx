"use client";
import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import {
  AlertTriangle, ArrowLeft, ArrowRight, Briefcase, Check, ClipboardList, LoaderCircle, Minus, PackageOpen, Plus, Search, Trash2, Users, X,
} from "lucide-react";
import { CONDITIONS } from "@/lib/equipmentLabels";
import { Avatar } from "@/components/ui";
import { saveSlip, warnOverlaps } from "./actions";

type Eq = {
  id: number; ref: string; name: string; quantity: number; condition: string;
  availability: string; categoryId: number | null; available: number; catLabel: string;
};
type Line = { equipmentId: number; quantity: number; conditionOut: string; noteOut: string };
type Person = { id: number; name: string; color?: string | null };

const STEPS = [
  { title: "Cadre", hint: "Projet, dates et lieu", icon: Briefcase },
  { title: "Équipe", hint: "Qui part avec le matériel", icon: Users },
  { title: "Matériel", hint: "Ce qui sort du stock", icon: PackageOpen },
] as const;

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <button className="btn-gold" disabled={pending}>
      {pending ? <LoaderCircle size={16} className="animate-spin" /> : <Check size={16} />} Enregistrer le bon
    </button>
  );
}

/**
 * Bon de sortie. En fenêtre (`closeHref`), il se remplit en trois étapes ; sur la page d'un brouillon,
 * les trois parties sont affichées l'une sous l'autre.
 */
export function SlipForm({
  actionId, people, projects, equipment, initial, closeHref, error,
}: {
  actionId?: number;
  people: Person[];
  projects: { id: number; title: string; clientName: string | null }[];
  equipment: Eq[];
  initial?: {
    projectId: number | null; offProjectReason: string | null;
    outAt: string; expectedReturn: string; location: string;
    responsibleUserId: number | null; memberIds: number[]; notes: string | null;
    lines: Line[];
  };
  /** Présent quand le formulaire est affiché dans une fenêtre. */
  closeHref?: string;
  error?: string;
}) {
  const modal = !!closeHref;
  const [step, setStep] = useState(0);
  const [stepError, setStepError] = useState<string | null>(null);
  const [offProject, setOffProject] = useState(!!initial?.offProjectReason && !initial?.projectId);
  const [projectId, setProjectId] = useState(String(initial?.projectId ?? ""));
  const [reason, setReason] = useState(initial?.offProjectReason ?? "");
  const [members, setMembers] = useState<number[]>(initial?.memberIds ?? []);
  const [responsible, setResponsible] = useState(String(initial?.responsibleUserId ?? ""));
  const [outAt, setOutAt] = useState(initial?.outAt ?? "");
  const [expectedReturn, setExpectedReturn] = useState(initial?.expectedReturn ?? "");
  const [location, setLocation] = useState(initial?.location ?? "");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [lines, setLines] = useState<Line[]>(initial?.lines ?? []);
  const [overlapMsg, setOverlapMsg] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const cats = useMemo(() => [...new Set(equipment.map((e) => e.catLabel))].sort(), [equipment]);
  const filtered = useMemo(() => {
    const t = norm(q.trim());
    return equipment.filter((e) => (!t || norm(`${e.name} ${e.ref} ${e.catLabel}`).includes(t)) && (!cat || e.catLabel === cat));
  }, [equipment, q, cat]);
  const project = projects.find((p) => String(p.id) === projectId);
  const blockedOf = (e: Eq) => e.available <= 0 || e.condition === "en_panne" || e.condition === "en_reparation" || e.availability === "en_maintenance";
  const units = lines.reduce((n, l) => n + l.quantity, 0);

  function toggleMember(id: number) {
    setMembers((m) => {
      const next = m.includes(id) ? m.filter((x) => x !== id) : [...m, id];
      if (!next.includes(Number(responsible))) setResponsible(next.length === 1 ? String(next[0]) : "");
      return next;
    });
  }
  useEffect(() => {
    if (members.length === 1 && !responsible) setResponsible(String(members[0]));
  }, [members, responsible]);

  function refreshOverlaps(nextLines = lines, a = outAt, b = expectedReturn) {
    if (!a || !b || !nextLines.length) { setOverlapMsg(null); return; }
    startTransition(async () => {
      const hits: string[] = [];
      for (const l of nextLines) {
        for (const r of await warnOverlaps(l.equipmentId, a, b, actionId)) {
          const e = equipment.find((x) => x.id === l.equipmentId);
          hits.push(`${e?.name ?? l.equipmentId} déjà sur ${r.number} (qté ${r.quantity})`);
        }
      }
      setOverlapMsg(hits.length ? [...new Set(hits)].join(" · ") : null);
    });
  }
  useEffect(() => {
    refreshOverlaps();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outAt, expectedReturn, lines.map((l) => l.equipmentId).join(",")]);

  const addLine = (e: Eq) => {
    if (blockedOf(e) || lines.some((l) => l.equipmentId === e.id)) return;
    setLines([...lines, { equipmentId: e.id, quantity: 1, conditionOut: e.condition in CONDITIONS ? e.condition : "bon", noteOut: "" }]);
  };
  const updateLine = (id: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.equipmentId === id ? { ...l, ...patch } : l)));
  const removeLine = (id: number) => setLines((ls) => ls.filter((l) => l.equipmentId !== id));

  function check(s: number): string | null {
    if (s === 0) {
      if (!offProject && !projectId) return "Choisissez le projet, ou passez en « Hors projet ».";
      if (offProject && !reason.trim()) return "Indiquez le motif de la sortie hors projet.";
      if (!outAt || !expectedReturn) return "Indiquez la date de sortie et le retour prévu.";
      if (expectedReturn <= outAt) return "Le retour prévu doit être après la sortie.";
      if (!location.trim()) return "Indiquez le lieu du tournage.";
    }
    if (s === 1 && !responsible) return "Choisissez la personne responsable du matériel.";
    if (s === 2 && !lines.length) return "Ajoutez au moins un matériel.";
    return null;
  }
  const next = () => {
    const err = check(step);
    setStepError(err);
    if (!err) setStep((x) => Math.min(x + 1, STEPS.length - 1));
  };

  const show = (s: number) => !modal || step === s;

  const body = (
    <>
      {/* ── 1. Cadre ── */}
      <section className={show(0) ? (modal ? "space-y-4" : "card card-pad space-y-4") : "hidden"}>
        {!modal && <p className="h-section">Cadre de la sortie</p>}
        <div className="flex rounded-lg bg-navy-50 p-1" role="radiogroup" aria-label="Type de sortie">
          {[["projet", "Pour un projet"], ["hors", "Hors projet"]].map(([k, label]) => {
            const on = (k === "hors") === offProject;
            return (
              <button key={k} type="button" role="radio" aria-checked={on} onClick={() => { setOffProject(k === "hors"); setStepError(null); }}
                className={`flex-1 rounded-md px-3 py-2 text-sm font-semibold transition ${on ? "bg-white text-navy ring-1 ring-navy-100" : "text-navy-600/70 hover:text-navy"}`}>
                {label}
              </button>
            );
          })}
        </div>
        {offProject ? (
          <label className="block"><span className="label">Motif de la sortie</span>
            <input name="offProjectReason" className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Tournage interne, prêt, réparation…" />
          </label>
        ) : (
          <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
            <label className="block"><span className="label">Projet</span>
              <select name="projectId" className="input" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                <option value="">Choisir un projet…</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.title}{p.clientName ? ` — ${p.clientName}` : ""}</option>)}
              </select>
            </label>
            <div><span className="label">Client</span><p className="input flex items-center bg-navy-50/60 text-navy-600">{project?.clientName ?? "—"}</p></div>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block"><span className="label">Sortie le</span>
            <input name="outAt" type="datetime-local" className="input" value={outAt} onChange={(e) => setOutAt(e.target.value)} />
          </label>
          <label className="block"><span className="label">Retour prévu le</span>
            <input name="expectedReturn" type="datetime-local" className="input" min={outAt || undefined} value={expectedReturn} onChange={(e) => setExpectedReturn(e.target.value)} />
          </label>
        </div>
        <label className="block"><span className="label">Lieu du tournage</span>
          <input name="location" className="input" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Plateau du Héron, Lac Assal…" />
        </label>
        <label className="block"><span className="label">Notes <span className="font-normal text-navy-600/60">(facultatif)</span></span>
          <textarea name="notes" className="input min-h-[72px] py-2" rows={2} defaultValue={initial?.notes ?? ""} />
        </label>
      </section>

      {/* ── 2. Équipe ── */}
      <section className={show(1) ? (modal ? "space-y-4" : "card card-pad space-y-4") : "hidden"}>
        {!modal && <p className="h-section">Équipe</p>}
        <div>
          <p className="label">Qui part sur le tournage ? <span className="font-normal text-navy-600/60">({members.length} sélectionné{members.length > 1 ? "s" : ""})</span></p>
          <div className="grid gap-2 sm:grid-cols-2">
            {people.map((p) => {
              const on = members.includes(p.id);
              return (
                <button key={p.id} type="button" onClick={() => toggleMember(p.id)} aria-pressed={on}
                  className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${on ? "border-navy bg-navy-50/70 ring-1 ring-navy" : "border-navy-100 hover:bg-navy-50/50"}`}>
                  <Avatar name={p.name} color={p.color} size={32} />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-navy">{p.name}</span>
                  <span className={`grid h-5 w-5 place-items-center rounded-md border ${on ? "border-navy bg-navy text-white" : "border-navy-200"}`}>{on && <Check size={13} strokeWidth={3} />}</span>
                </button>
              );
            })}
          </div>
        </div>
        <label className="block"><span className="label">Responsable du matériel</span>
          <select name="responsibleUserId" className="input" value={responsible} onChange={(e) => setResponsible(e.target.value)}>
            <option value="">Choisir…</option>
            {(members.length ? people.filter((p) => members.includes(p.id)) : people).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <span className="mt-1 block text-xs text-navy-600/65">Il signe la sortie et rend des comptes au retour.</span>
        </label>
      </section>

      {/* ── 3. Matériel ── */}
      <section className={show(2) ? (modal ? "space-y-4" : "card card-pad space-y-4") : "hidden"}>
        {!modal && <p className="h-section">Matériel emporté</p>}
        {lines.length > 0 && (
          <div className="rounded-xl border border-navy-100">
            <p className="flex items-center justify-between border-b border-navy-100 bg-navy-50/60 px-3 py-2 text-xs font-bold uppercase tracking-wider text-navy-600/75">
              <span>Dans le bon</span><span>{lines.length} article{lines.length > 1 ? "s" : ""} · {units} unité{units > 1 ? "s" : ""}</span>
            </p>
            <ul className="divide-y divide-navy-100">
              {lines.map((l) => {
                const e = equipment.find((x) => x.id === l.equipmentId);
                if (!e) return null;
                return (
                  <li key={l.equipmentId} className="grid gap-2 p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-navy">{e.name}</p>
                      <p className="text-xs text-navy-600/65"><span className="font-mono">{e.ref}</span> · {e.available} disponible{e.available > 1 ? "s" : ""}</p>
                      <input className="input mt-2 h-8 text-[13px]" value={l.noteOut} placeholder="Remarque : 2 batteries + chargeur…" onChange={(ev) => updateLine(l.equipmentId, { noteOut: ev.target.value })} />
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center rounded-lg border border-navy-200">
                        <button type="button" aria-label="Moins" className="grid h-8 w-8 place-items-center text-navy-600 hover:bg-navy-50 disabled:opacity-30" disabled={l.quantity <= 1} onClick={() => updateLine(l.equipmentId, { quantity: l.quantity - 1 })}><Minus size={14} /></button>
                        <span className="w-8 text-center text-sm font-bold tabular-nums text-navy">{l.quantity}</span>
                        <button type="button" aria-label="Plus" className="grid h-8 w-8 place-items-center text-navy-600 hover:bg-navy-50 disabled:opacity-30" disabled={l.quantity >= e.available} onClick={() => updateLine(l.equipmentId, { quantity: l.quantity + 1 })}><Plus size={14} /></button>
                      </div>
                      <select aria-label="État au départ" className="input h-8 w-auto text-[13px]" value={l.conditionOut} onChange={(ev) => updateLine(l.equipmentId, { conditionOut: ev.target.value })}>
                        {Object.entries(CONDITIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                      <button type="button" aria-label={`Retirer ${e.name}`} className="grid h-8 w-8 place-items-center rounded-lg text-red-600 hover:bg-red-50" onClick={() => removeLine(l.equipmentId)}><Trash2 size={15} /></button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {overlapMsg && (
          <p className="flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900"><AlertTriangle size={16} className="mt-0.5 shrink-0" /><span><b>Chevauchement possible :</b> {overlapMsg}</span></p>
        )}
        <div>
          <div className="mb-2 flex flex-wrap gap-2">
            <label className="relative min-w-[200px] flex-1">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-600/50" />
              <input className="input pl-9" placeholder="Chercher : caméra, micro, réf…" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <select className="input w-auto" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Catégorie">
              <option value="">Toutes catégories</option>
              {cats.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <ul className="max-h-72 divide-y divide-navy-100 overflow-y-auto rounded-xl border border-navy-100">
            {filtered.map((e) => {
              const blocked = blockedOf(e);
              const added = lines.some((l) => l.equipmentId === e.id);
              return (
                <li key={e.id}>
                  <button type="button" disabled={blocked || added} onClick={() => addLine(e)}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-navy-50/60 disabled:cursor-not-allowed disabled:hover:bg-transparent">
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-sm font-semibold ${blocked ? "text-navy-600/45" : "text-navy"}`}>{e.name}</span>
                      <span className="block truncate text-xs text-navy-600/60"><span className="font-mono">{e.ref}</span> · {e.catLabel}</span>
                    </span>
                    {blocked
                      ? <span className="badge-red">{e.available <= 0 ? "Tout est sorti" : e.availability === "en_maintenance" ? "Maintenance" : CONDITIONS[e.condition] ?? "Indisponible"}</span>
                      : <span className="badge-green">{e.available}/{e.quantity} dispo</span>}
                    <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${added ? "bg-emerald-500 text-white" : blocked ? "text-navy-600/25" : "bg-gold text-navy-900"}`}>
                      {added ? <Check size={15} strokeWidth={3} /> : <Plus size={15} />}
                    </span>
                  </button>
                </li>
              );
            })}
            {filtered.length === 0 && <li className="px-3 py-6 text-center text-sm text-navy-600/60">Aucun matériel trouvé.</li>}
          </ul>
        </div>
      </section>
    </>
  );

  const hidden = (
    <>
      {actionId ? <input type="hidden" name="id" value={actionId} /> : null}
      {offProject && <input type="hidden" name="projectId" value="" />}
      {!offProject && <input type="hidden" name="offProjectReason" value="" />}
      {members.map((id) => <input key={id} type="hidden" name="memberIds" value={id} />)}
      {lines.map((l) => (
        <span key={l.equipmentId}>
          <input type="hidden" name="equipmentId" value={l.equipmentId} />
          <input type="hidden" name="qty" value={l.quantity} />
          <input type="hidden" name="conditionOut" value={l.conditionOut} />
          <input type="hidden" name="noteOut" value={l.noteOut} />
        </span>
      ))}
    </>
  );

  if (!modal) {
    return (
      <form action={saveSlip} noValidate onSubmit={(e) => { const err = check(0) ?? check(1) ?? check(2); setStepError(err); if (err) e.preventDefault(); }} className="space-y-5">
        {hidden}
        {body}
        {stepError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{stepError}</p>}
        <SaveButton />
      </form>
    );
  }

  return (
    <form action={saveSlip} noValidate onKeyDown={(e) => {
      // Entrée passe à l'étape suivante au lieu d'envoyer le bon trop tôt.
      if (e.key === "Enter" && step < STEPS.length - 1 && (e.target as HTMLElement).tagName === "INPUT") { e.preventDefault(); next(); }
    }} onSubmit={(e) => {
      const bad = [0, 1, 2].find((s) => check(s));
      if (bad !== undefined) { e.preventDefault(); setStep(bad); setStepError(check(bad)); }
    }}>
      {hidden}
      <div className="sticky top-0 z-10 border-b border-navy-100 bg-white px-5 pb-4 pt-4 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gold-100 text-amber-800"><ClipboardList size={20} /></span>
            <div className="min-w-0">
              <h2 id="slip-modal-title" className="truncate text-lg font-bold text-navy">Nouveau bon de sortie</h2>
              <p className="truncate text-sm text-navy-600/70">Étape {step + 1} sur 3 · {STEPS[step].hint}</p>
            </div>
          </div>
          <Link href={closeHref!} scroll={false} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-navy-600 hover:bg-navy-50" aria-label="Fermer"><X size={18} /></Link>
        </div>
        <ol className="mt-4 grid grid-cols-3 gap-2">
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            const done = i < step;
            return (
              <li key={s.title}>
                <button type="button" onClick={() => { if (i <= step) { setStep(i); setStepError(null); } else next(); }}
                  className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-sm font-semibold transition ${i === step ? "border-navy bg-navy text-white" : done ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-navy-100 text-navy-600/60"}`}>
                  <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs ${i === step ? "bg-white/20" : done ? "bg-emerald-500 text-white" : "bg-navy-50"}`}>
                    {done ? <Check size={13} strokeWidth={3} /> : <Icon size={13} />}
                  </span>
                  <span className="truncate">{s.title}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="p-5 sm:p-6">
        {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p>}
        {body}
        {stepError && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{stepError}</p>}
      </div>

      <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-navy-100 bg-[#f7f8fa] px-5 py-4 sm:px-6">
        <span className="text-sm text-navy-600/75">
          {members.length} personne{members.length > 1 ? "s" : ""} · {lines.length} article{lines.length > 1 ? "s" : ""}
        </span>
        <span className="flex gap-2">
          {step > 0
            ? <button type="button" className="btn-ghost" onClick={() => { setStep(step - 1); setStepError(null); }}><ArrowLeft size={16} /> Précédent</button>
            : <Link href={closeHref!} scroll={false} className="btn-ghost">Annuler</Link>}
          {step < STEPS.length - 1
            ? <button type="button" className="btn-primary" onClick={next}>Suivant <ArrowRight size={16} /></button>
            : <SaveButton />}
        </span>
      </div>
    </form>
  );
}
