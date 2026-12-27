import { betterAuth } from "better-auth/minimal";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { expo } from "@better-auth/expo";
import { createDb } from "./db/index.js";
import * as schema from "./db/schema.js";
import type { Env } from "./env.js";

export function createAuth(
  env: Env,
  executionCtx?: { waitUntil: (promise: Promise<unknown>) => void },
) {
  const db = createDb(env.DB);
  const extraOrigins = (env.CORS_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  return betterAuth({
    database: drizzleAdapter(db, {
      provider: "sqlite",
      schema,
    }),
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
      },
    },
    plugins: [expo()],
    trustedOrigins: [
      "smara://",
      "exp://",
      "http://localhost:8081",
      "http://localhost:19006",
      "http://localhost:3000",
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      "http://localhost:4173",
      ...extraOrigins,
    ],
    advanced: {
      ipAddress: {
        ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"],
      },
      ...(executionCtx
        ? {
            backgroundTasks: {
              handler: (promise: Promise<unknown>) => {
                executionCtx.waitUntil(promise);
              },
            },
          }
        : {}),
    },
  });
}

export type AuthInstance = ReturnType<typeof createAuth>;
