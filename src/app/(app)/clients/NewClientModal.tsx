"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import { AlertTriangle, Building, Building2, Check, ChevronDown, Hotel, Landmark, LoaderCircle, Mail, MapPin, Phone, Store, UserRound, Users, X } from "lucide-react";

const TYPES = [
  { key: "particulier", label: "Particulier", icon: UserRound },
  { key: "entreprise", label: "Société", icon: Building2 },
  { key: "restaurant", label: "Restaurant / commerce", icon: Store },
  { key: "hotel", label: "Hôtel", icon: Hotel },
  { key: "association", label: "Association", icon: Users },
  { key: "etablissement_public", label: "Établissement public", icon: Building },
  { key: "institution", label: "Institution", icon: Landmark },
] as const;

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const digits = (s: string) => s.replace(/\D/g, "").slice(-8);

function Save() {
  const { pending } = useFormStatus();
  return (
    <button className="btn-gold" disabled={pending}>
      {pending ? <LoaderCircle size={16} className="animate-spin" /> : <Check size={16} />} Créer le client
    </button>
  );
}

/** Fenêtre « Nouveau client » : le formulaire s'adapte au type (particulier ou organisation). */
export function NewClientModal({
  action, closeHref, back, existing, error,
}: {
  action: (fd: FormData) => void;
  closeHref: string;
  /** Page d'origine (devis, facture…) où revenir avec le nouveau client. */
  back?: string;
  existing: { id: number; name: string; phone: string | null }[];
  error?: string;
}) {
  const [type, setType] = useState("particulier");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [more, setMore] = useState(false);
  const org = type !== "particulier";

  // Doublon probable : même nom (sans accents ni ponctuation) ou même numéro de téléphone.
  const dup = useMemo(() => {
    const n = norm(name);
    const p = digits(phone);
    return existing.find((c) => (n.length >= 3 && norm(c.name) === n) || (p.length >= 6 && c.phone && digits(c.phone) === p));
  }, [existing, name, phone]);

  return (
    <form action={action}>
      {back && <input type="hidden" name="back" value={back} />}
      <input type="hidden" name="type" value={type} />

      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-navy-100 bg-white px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-navy-50 text-navy">{org ? <Building2 size={20} /> : <UserRound size={20} />}</span>
          <div className="min-w-0">
            <h2 id="client-modal-title" className="truncate text-lg font-bold text-navy">{name.trim() || "Nouveau client"}</h2>
            <p className="truncate text-sm text-navy-600/70">{TYPES.find((t) => t.key === type)?.label}</p>
          </div>
        </div>
        <Link href={closeHref} scroll={false} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-navy-600 hover:bg-navy-50" aria-label="Fermer"><X size={18} /></Link>
      </div>

      <div className="space-y-6 p-5 sm:p-6">
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p>}

        <fieldset>
          <legend className="label">Type de client</legend>
          <div className="flex flex-wrap gap-2">
            {TYPES.map((t) => {
              const Icon = t.icon;
              const on = type === t.key;
              return (
                <button key={t.key} type="button" onClick={() => setType(t.key)} aria-pressed={on}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold transition ${on ? "border-navy bg-navy text-white" : "border-navy-200 bg-white text-navy-700 hover:bg-navy-50"}`}>
                  <Icon size={15} /> {t.label}
                </button>
              );
            })}
          </div>
        </fieldset>

        <section className="grid gap-4 sm:grid-cols-[1fr_160px]">
          <label className={`block ${org ? "" : "sm:col-span-2"}`}>
            <span className="label">{org ? "Raison sociale" : "Nom et prénom"} <span className="text-red-600">*</span></span>
            <input name="name" className="input h-11 text-[15px] font-semibold" required autoFocus value={name} onChange={(e) => setName(e.target.value)}
              placeholder={org ? "Djibouti Télécom, Hôtel Kempinski…" : "Ahmed Moussa"} />
          </label>
          {org && <label className="block"><span className="label">Sigle</span><input name="acronym" className="input h-11" placeholder="DT" /></label>}
        </section>

        {dup && (
          <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <span>
              Ce client existe peut-être déjà : <b>{dup.name}</b>{dup.phone ? ` (${dup.phone})` : ""}.{" "}
              <Link href={`/clients/${dup.id}`} className="font-bold underline">Ouvrir sa fiche</Link> ou continuez pour en créer un autre.
            </span>
          </p>
        )}

        <section>
          <p className="h-section mb-3">Coordonnées</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="label">Téléphone</span>
              <span className="relative block"><Phone size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-600/45" />
                <input name="phone" type="tel" className="input pl-9" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+253 77 00 00 00" /></span>
            </label>
            <label className="block"><span className="label">E-mail</span>
              <span className="relative block"><Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-600/45" />
                <input name="email" type="email" className="input pl-9" placeholder="contact@exemple.dj" /></span>
            </label>
            <label className="block sm:col-span-2"><span className="label">Adresse</span>
              <span className="relative block"><MapPin size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-600/45" />
                <input name="address" className="input pl-9" placeholder="Quartier, rue, ville" /></span>
            </label>
          </div>
        </section>

        {org && (
          <section className="rounded-xl border border-navy-100">
            <button type="button" onClick={() => setMore(!more)} aria-expanded={more} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left">
              <span>
                <span className="block text-sm font-bold text-navy">Informations pour les devis et contrats</span>
                <span className="block text-xs text-navy-600/65">NIF, représentant légal, personne référente. Vous pourrez les compléter plus tard.</span>
              </span>
              <ChevronDown size={18} className={`shrink-0 text-navy-600/60 transition ${more ? "rotate-180" : ""}`} />
            </button>
            <div className={more ? "grid gap-4 border-t border-navy-100 p-4 sm:grid-cols-2" : "hidden"}>
              <label className="block sm:col-span-2"><span className="label">NIF / immatriculation</span><input name="nif" className="input" /></label>
              <label className="block"><span className="label">Représentant légal</span>
                <span className="flex gap-2">
                  <select name="repCivility" className="input w-24 shrink-0" defaultValue="">
                    <option value="">—</option><option value="M.">M.</option><option value="Mme">Mme</option>
                  </select>
                  <input name="repName" className="input" placeholder="Nom" />
                </span>
              </label>
              <label className="block"><span className="label">Qualité</span><input name="repTitle" className="input" placeholder="Directeur général, Gérant…" /></label>
              <label className="block"><span className="label">Personne référente</span><input name="contactName" className="input" placeholder="Qui suit le projet chez le client" /></label>
              <label className="block"><span className="label">Fonction</span><input name="contactRole" className="input" placeholder="Chargée de communication…" /></label>
            </div>
          </section>
        )}

        <label className="block"><span className="label">Notes <span className="font-normal text-navy-600/60">(facultatif)</span></span>
          <textarea name="notes" className="input min-h-[64px] py-2" rows={2} placeholder="Préférences, historique, comment il nous a connus…" />
        </label>
      </div>

      <div className="sticky bottom-0 flex justify-end gap-2 border-t border-navy-100 bg-[#f7f8fa] px-5 py-4 sm:px-6">
        <Link href={closeHref} scroll={false} className="btn-ghost">Annuler</Link>
        <Save />
      </div>
    </form>
  );
}
