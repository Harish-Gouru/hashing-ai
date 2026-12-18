import Link from "next/link";
import ServerStatus from "../login/server-status";
import RegisterForm from "./register-form";

export default function RegisterPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10">
      <div className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-8">
        <h1 className="text-2xl font-semibold text-slate-900">Create an account</h1>
        <p className="mb-6 mt-1 text-sm text-slate-600">
          Anyone can use the general chat. Company employees get access to company
          data after an admin approves them.
        </p>
        <ServerStatus />
        <RegisterForm />
        <p className="mt-6 text-center text-sm text-slate-600">
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-blue-800 hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </main>
  );
}
