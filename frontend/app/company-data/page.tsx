import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { callBackend, getUser } from "@/lib/session";
import AppShell from "../app-shell";
import AddRow from "./add-row";
import CompanyRow from "./company-row";
import type { CompanyInfo, Row } from "./types";

type Params = Promise<{ [key: string]: string | string[] | undefined }>;

type RowPage = { rows: Row[]; total: number; page: number; page_size: number };

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

async function CompanyData({ searchParams }: { searchParams: Params }) {
  const user = await getUser();
  if (user.role !== "admin") redirect("/");
  const params = await searchParams;

  const infoRes = await callBackend("/admin/company");
  if (!infoRes.ok) throw new Error("The company data could not be loaded.");
  const info: CompanyInfo = await infoRes.json();

  const table =
    info.tables.find((t) => t.name === one(params.table)) ?? info.tables[0];
  const page = Math.max(1, Number(one(params.page)) || 1);
  const search = (one(params.search) ?? "").slice(0, 100);
  const query = new URLSearchParams({ page: String(page), search });
  const rowsRes = await callBackend(`/admin/company/${table.name}?${query}`);
  if (!rowsRes.ok) throw new Error("The rows could not be loaded.");
  const data: RowPage = await rowsRes.json();
  const pages = Math.max(1, Math.ceil(data.total / data.page_size));
  const canSearch = table.columns.some((c) => c.type === "text");

  const link = (next: Record<string, string | number>) =>
    `/company-data?${new URLSearchParams({
      table: table.name,
      ...(search ? { search } : {}),
      ...Object.fromEntries(Object.entries(next).map(([k, v]) => [k, String(v)])),
    })}`;

  return (
    <AppShell user={user}>
      <main className="mx-auto max-w-6xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-slate-900">Company data</h1>
        <p className="mt-1 text-slate-600">
          The AI answers database questions from these tables. When you change a
          row, saved answers that used it are checked again.
        </p>

        <nav aria-label="Tables" className="mt-6 flex flex-wrap gap-2">
          {info.tables.map((t) => (
            <Link
              key={t.name}
              href={`/company-data?table=${t.name}`}
              aria-current={t.name === table.name ? "page" : undefined}
              className={`rounded-full px-4 py-1.5 text-sm ${
                t.name === table.name
                  ? "bg-blue-900 text-white"
                  : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {t.label}
            </Link>
          ))}
        </nav>

        <AddRow key={table.name} table={table} info={info} />

        {canSearch && (
          <form action="/company-data" className="mt-6 flex gap-2">
            <input type="hidden" name="table" value={table.name} />
            <label htmlFor="row-search" className="sr-only">
              Search {table.label.toLowerCase()}
            </label>
            <input
              id="row-search"
              name="search"
              defaultValue={search}
              maxLength={100}
              placeholder={`Search ${table.label.toLowerCase()}`}
              className="w-full max-w-sm rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-blue-700"
            />
            <button
              type="submit"
              className="rounded-md border border-slate-300 bg-white px-4 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
            >
              Search
            </button>
            {search && (
              <Link
                href={`/company-data?table=${table.name}`}
                className="px-2 py-1.5 text-sm text-blue-800 hover:underline"
              >
                Clear
              </Link>
            )}
          </form>
        )}

        <p className="mt-4 text-sm text-slate-600">
          {data.total} {data.total === 1 ? "row" : "rows"}
          {search && ` found for "${search}"`}
        </p>
        <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-700">
              <tr>
                <th className="px-3 py-2 font-medium">ID</th>
                {table.columns.map((column) => (
                  <th key={column.name} className="px-3 py-2 font-medium">
                    {column.label}
                  </th>
                ))}
                <th className="px-3 py-2">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <CompanyRow key={row.id} table={table} info={info} row={row} />
              ))}
              {data.rows.length === 0 && (
                <tr>
                  <td colSpan={table.columns.length + 2} className="px-3 py-6 text-center text-slate-600">
                    No rows yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {pages > 1 && (
          <nav aria-label="Pages" className="mt-4 flex items-center gap-3 text-sm">
            {data.page > 1 && (
              <Link href={link({ page: data.page - 1 })} className="text-blue-800 hover:underline">
                Previous
              </Link>
            )}
            <span className="text-slate-600">
              Page {data.page} of {pages}
            </span>
            {data.page < pages && (
              <Link href={link({ page: data.page + 1 })} className="text-blue-800 hover:underline">
                Next
              </Link>
            )}
          </nav>
        )}
      </main>
    </AppShell>
  );
}

export default function CompanyDataPage({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense fallback={<p className="p-6 text-slate-600">Loading...</p>}>
      <CompanyData searchParams={searchParams} />
    </Suspense>
  );
}
