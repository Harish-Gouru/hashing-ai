import { Suspense } from "react";

async function SystemStatus() {
  const url = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";
  const res = await fetch(`${url}/health`, { cache: "no-store" });
  const data = await res.json();
  return (
    <main>
      <h1>Hashing.AI</h1>
      <p>Backend: {data.status}</p>
      <p>Database: {data.database}</p>
    </main>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<p>Loading...</p>}>
      <SystemStatus />
    </Suspense>
  );
}