import { defineConfig } from "drizzle-kit";

const driver = process.env.DATABASE_DRIVER ?? "mysql";

const config = driver === "sqlite"
  ? defineConfig({
      schema: "./drizzle/schema.ts",
      out: "./drizzle-sqlite",
      dialect: "sqlite",
      dbCredentials: { url: process.env.DATABASE_URL ?? "./sandwich.db" },
    })
  : (() => {
      if (!process.env.DATABASE_URL) {
        throw new Error("DATABASE_URL is required for mysql/postgres drivers");
      }
      return defineConfig({
        schema: "./drizzle/schema.ts",
        out: "./drizzle",
        dialect: "mysql",
        dbCredentials: { url: process.env.DATABASE_URL },
      });
    })();

export default config;
