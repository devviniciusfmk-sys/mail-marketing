// SCREEN — Create contact. Part of CRUD screen 3.
import { PageHeader } from "@/components/ui";
import { listAllLists } from "../actions";
import { NewContactForm } from "./_NewContactForm";

export default async function NewContactPage() {
  const lists = await listAllLists();

  return (
    <>
      <PageHeader title="New contact" subtitle="Add a single contact to your audience." />
      <NewContactForm lists={lists} />
    </>
  );
}
