import "server-only";

export const BACKEND_URL = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";
export const COOKIE_NAME = "hashing_session";

export type User = {
  id: number;
  name: string;
  email: string;
  role: "employee" | "admin";
  changed_answers?: number;
};
