import { eq } from "drizzle-orm";
import { InsertUser, users } from "../drizzle/schema";
import { ENV } from "./_core/env";

// ── Driver-aware DB factory ───────────────────────────────────────────────────
// Supports SQLite (self-hosted) and MySQL (Manus/production).
// DATABASE_DRIVER env var selects the driver; defaults to mysql for backward compat.

type AnyDrizzle = ReturnType<typeof import("drizzle-orm/better-sqlite3").drizzle>
                | ReturnType<typeof import("drizzle-orm/mysql2").drizzle>;

let _db: AnyDrizzle | null = null;

export async function getDb(): Promise<AnyDrizzle | null> {
  if (_db) return _db;

  const driver = process.env.DATABASE_DRIVER ?? "mysql";

  try {
    if (driver === "sqlite") {
      const { default: Database } = await import("better-sqlite3");
      const { drizzle } = await import("drizzle-orm/better-sqlite3");
      const dbPath = process.env.DATABASE_URL ?? "./sandwich.db";
      const sqlite = new Database(dbPath);
      _db = drizzle(sqlite) as AnyDrizzle;
      console.log(`[Database] SQLite connected: ${dbPath}`);
    } else {
      if (!process.env.DATABASE_URL) {
        console.warn("[Database] DATABASE_URL not set — DB unavailable");
        return null;
      }
      const { drizzle } = await import("drizzle-orm/mysql2");
      _db = drizzle(process.env.DATABASE_URL) as AnyDrizzle;
      console.log("[Database] MySQL connected");
    }
  } catch (error) {
    console.warn("[Database] Failed to connect:", error);
    _db = null;
  }

  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = { openId: user.openId };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = "admin";
      updateSet.role = "admin";
    }

    if (!values.lastSignedIn) values.lastSignedIn = new Date();
    if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();

    const driver = process.env.DATABASE_DRIVER ?? "mysql";
    if (driver === "sqlite") {
      // SQLite: upsert via insert + onConflictDoUpdate
      const { drizzle: _d, ...rest } = await import("drizzle-orm/better-sqlite3");
      const sqliteDb = db as ReturnType<typeof _d>;
      await sqliteDb
        .insert(users)
        .values(values)
        .onConflictDoUpdate({ target: users.openId, set: updateSet });
    } else {
      const mysqlDb = db as ReturnType<typeof import("drizzle-orm/mysql2").drizzle>;
      await mysqlDb.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
    }
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}
