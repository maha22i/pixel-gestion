import { redirect } from "next/navigation";

/** Ancienne adresse : le bon se crée désormais dans une fenêtre sur la liste des sorties. */
export default function NewSlipPage({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const q = new URLSearchParams({ nouveau: "1" });
  for (const k of ["err", "msg", "materiel"]) if (searchParams[k]) q.set(k, searchParams[k]!);
  if (searchParams.projet) q.set("projet_bon", searchParams.projet);
  redirect(`/materiel/sorties?${q}`);
}
