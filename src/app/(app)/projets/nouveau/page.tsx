import { redirect } from "next/navigation";

/** Ancienne adresse : le projet se crée désormais dans une fenêtre, sur la liste des projets. */
export default function NewProject({ searchParams }: { searchParams: { client?: string; type?: string } }) {
  const q = new URLSearchParams({ nouveau: "1" });
  if (searchParams.client) q.set("client", searchParams.client);
  if (searchParams.type) q.set("type", searchParams.type);
  redirect(`/projets?${q}`);
}
