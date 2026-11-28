import { redirect } from "next/navigation";

/** Ancienne adresse : le client se crée désormais dans une fenêtre sur la liste des clients. */
export default function NewClient({ searchParams }: { searchParams: { back?: string } }) {
  const q = new URLSearchParams({ nouveau: "1" });
  if (searchParams.back && searchParams.back.startsWith("/") && !searchParams.back.startsWith("//")) q.set("back", searchParams.back);
  redirect(`/clients?${q}`);
}
