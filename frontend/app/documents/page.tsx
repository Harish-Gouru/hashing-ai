import { Suspense } from "react";
import { redirect } from "next/navigation";
import { callBackend, getUser } from "@/lib/session";
import Header from "../header";
import DocumentRow, { type CompanyDocument } from "./document-row";
import UploadForm from "./upload-form";

async function Documents() {
  const user = await getUser();
  if (user.role !== "admin") redirect("/");

  const res = await callBackend("/admin/documents");
  if (!res.ok) throw new Error("The documents could not be loaded.");
  const documents: CompanyDocument[] = await res.json();

  return (
    <>
      <Header user={user} />
      <main className="mx-auto max-w-2xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-slate-900">Documents</h1>
        <p className="mt-1 text-slate-600">
          Upload a PDF, and people can ask questions about it. To update a file,
          upload it again with the same name.
        </p>
        <UploadForm />
        <h2 className="mt-10 text-lg font-semibold text-slate-900">
          All documents
        </h2>
        {documents.length === 0 ? (
          <p className="mt-2 text-slate-600">No documents yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {documents.map((document) => (
              <DocumentRow key={document.id} document={document} />
            ))}
          </ul>
        )}
      </main>
    </>
  );
}

export default function DocumentsPage() {
  return (
    <div className="min-h-screen bg-slate-100">
      <Suspense fallback={<p className="p-6 text-slate-600">Loading...</p>}>
        <Documents />
      </Suspense>
    </div>
  );
}
