import "dotenv/config";
import { defineConfig, env } from "prisma/config";

// Prioritaskan koneksi langsung (unpooled) bila tersedia agar `prisma migrate deploy` di Neon/Vercel tetap lancar.
const databaseUrl =
  process.env.DATABASE_URL_UNPOOLED?.trim() ||
  process.env.DIRECT_URL?.trim() ||
  env("DATABASE_URL");

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed/index.ts",
  },
  datasource: {
    url: databaseUrl,
  },
});
