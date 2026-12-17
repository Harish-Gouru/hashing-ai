import { Suspense } from "react";

async function BackendStatus() {
  const url = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";
  const res = await fetch(`${url}/health`, { cache: "no-store" });
  const data = await res.json();
  return <h1>Backend: {data.status}</h1>;
}

export default function Home() {
  return (
    <Suspense fallback={<p>Loading...</p>}>
      <BackendStatus />
    </Suspense>
  );
}