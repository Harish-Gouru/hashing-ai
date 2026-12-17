import { Suspense } from "react";
import { redirect } from "next/navigation";
import { callBackend, getUser } from "@/lib/session";
import Header from "../header";
import UploadForm from "./upload-form";

type CompanyDocument = {
  id: number;
  file_name: string;
  version: number;
  access_role: "employee" | "admin";
};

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
              <li
                key={document.id}
                className="flex justify-between gap-4 px-4 py-3"
              >
                <span className="min-w-0 break-words text-slate-900">
                  {document.file_name}
                </span>
                <span className="shrink-0 text-sm text-slate-600">
                  Version {document.version},{" "}
                  {document.access_role === "admin" ? "admins only" : "everyone"}
                </span>
              </li>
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
