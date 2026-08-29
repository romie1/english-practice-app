import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Migrations/introspection go through Supabase's direct (non-pooled)
    // connection — required for Prisma Migrate's advisory locks and DDL.
    url: process.env["DIRECT_URL"],
  },
});
