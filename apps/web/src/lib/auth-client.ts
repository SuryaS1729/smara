import { createAuthClient } from "better-auth/react";

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL?.trim() || "http://localhost:8787"
).replace(/\/$/, "");

export const authClient = createAuthClient({
  baseURL: API_BASE_URL,
  fetchOptions: {
    credentials: "include",
  },
});
