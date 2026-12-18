import LoginForm from "./login-form";
import ServerStatus from "./server-status";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-8">
        <h1 className="text-2xl font-semibold text-slate-900">Hashing.AI</h1>
        <p className="mb-6 mt-1 text-sm text-slate-600">
          Log in to ask questions about your company data.
        </p>
        <ServerStatus />
        <LoginForm />
      </div>
    </main>
  );
}
