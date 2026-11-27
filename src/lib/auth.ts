import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { organization } from "better-auth/plugins";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { BRAND } from "@/lib/brand";
import { ac, roles } from "@/lib/roles";

export const auth = betterAuth({
  appName: BRAND.name,
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, { provider: "pg", schema, usePlural: false }),
  session: {
    expiresIn: 60 * 60 * 24 * 14,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    // Local build has no email provider yet; addresses are confirmed during the licence review.
    requireEmailVerification: false,
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: { "/sign-in/email": { window: 60, max: 10 }, "/sign-up/email": { window: 60, max: 5 } },
  },
  plugins: [
    organization({
      ac,
      roles,
      creatorRole: "owner",
      allowUserToCreateOrganization: true,
      schema: {
        organization: {
          additionalFields: {
            kind: { type: "string", required: true, input: true },
            status: { type: "string", required: false, defaultValue: "pending", input: false },
            registrationNo: { type: "string", required: false, input: true },
            county: { type: "string", required: false, input: true },
            licenceType: { type: "string", required: false, input: true },
            licenceNo: { type: "string", required: false, input: true },
          },
        },
      },
      organizationHooks: {
        beforeCreateOrganization: async ({ organization: org }) => {
          if (org.kind !== "cooperative" && org.kind !== "exporter") {
            throw new APIError("BAD_REQUEST", { message: "Choose a cooperative or a licensed exporter." });
          }
          const name = String(org.name ?? "").trim();
          if (name.length < 3 || name.length > 100) {
            throw new APIError("BAD_REQUEST", { message: "Use the registered name, between 3 and 100 characters." });
          }
          return { data: { ...org, name, status: "pending" } };
        },
      },
    }),
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
