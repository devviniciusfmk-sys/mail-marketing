// Contacts import page (CSV upload, column mapping, import run, result).
import { PageHeader } from "@/components/ui";
import { listAllLists } from "../actions";
import { CsvImportWizard } from "./_CsvImportWizard";

export default async function ContactsImportPage() {
  const lists = await listAllLists();

  return (
    <>
      <PageHeader
        title="Import contacts"
        subtitle="Upload a CSV file to bulk-import contacts into your audience."
      />
      <CsvImportWizard lists={lists} />
    </>
  );
}
