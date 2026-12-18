import type { Source } from "./types";

export default function SourceDetails({ source }: { source: Source }) {
  if (source.type === "web") {
    // Only open real web links, never other kinds of links.
    const safe = /^https?:\/\//.test(source.url);
    return (
      <p className="mt-2 text-sm text-slate-700">
        Web:{" "}
        {safe ? (
          <a
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-800 underline hover:text-blue-950"
          >
            {source.title}
          </a>
        ) : (
          source.title
        )}
      </p>
    );
  }
  if (source.type === "document") {
    return (
      <details className="mt-3 text-sm text-slate-700">
        <summary className="cursor-pointer">
          Source: {source.file_name}, page {source.page_number}
        </summary>
        <p className="mt-2 whitespace-pre-line rounded-md bg-white p-3">
          {source.content}
        </p>
      </details>
    );
  }
  return (
    <details className="mt-3 text-sm text-slate-700">
      <summary className="cursor-pointer">Source: company database</summary>
      <pre className="mt-2 whitespace-pre-wrap break-words rounded-md bg-white p-3">
        {source.sql}
      </pre>
      <div className="mt-2 max-h-64 overflow-auto">
        <table className="w-full text-left">
          <thead>
            <tr>
              {source.columns.map((column, index) => (
                <th key={index} className="border-b border-slate-300 py-1 pr-4">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {source.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((value, index) => (
                  <td key={index} className="border-b border-slate-200 py-1 pr-4">
                    {value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {source.more_rows && <p className="mt-1">Only the first rows are shown.</p>}
    </details>
  );
}
