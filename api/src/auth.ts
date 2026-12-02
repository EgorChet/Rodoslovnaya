import { createHmac, timingSafeEqual } from "crypto";
import type { NextFunction, Request, Response } from "express";

export type Role = "admin" | "viewer";

const SECRET = process.env.AUTH_SECRET || "rodoslovnaya-dev-secret-change-me";
const ADMIN_PASSWORD = () => process.env.ADMIN_PASSWORD?.trim() || "";
const VIEWER_PASSWORD = () => process.env.VIEWER_PASSWORD?.trim() || "";

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Which role a password opens, or undefined. Empty env passwords never match. */
export function roleForPassword(password: string): Role | undefined {
  const admin = ADMIN_PASSWORD();
  const viewer = VIEWER_PASSWORD();
  if (admin && safeEqual(password, admin)) return "admin";
  if (viewer && safeEqual(password, viewer)) return "viewer";
  return undefined;
}

export function createToken(role: Role, now = Date.now()): string {
  const exp = now + 30 * 24 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ exp, role })).toString("base64url");
  const sig = createHmac("sha256", SECRET).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function parseToken(token: string | undefined, now = Date.now()): Role | undefined {
  if (!token) return undefined;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return undefined;
  const expected = createHmac("sha256", SECRET).update(payload).digest("base64url");
  if (!safeEqual(sig, expected)) return undefined;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as { exp: number; role?: string };
    if (data.exp <= now) return undefined;
    return data.role === "admin" ? "admin" : data.role === "viewer" ? "viewer" : undefined;
  } catch {
    return undefined;
  }
}

declare module "express-serve-static-core" {
  interface Request {
    role?: Role;
  }
}

function bearer(req: Request): string | undefined {
  const h = req.headers.authorization;
  return h?.startsWith("Bearer ") ? h.slice(7) : undefined;
}

/** Any signed-in user (admin or viewer). */
export function requireUser(req: Request, res: Response, next: NextFunction): void {
  const role = parseToken(bearer(req));
  if (!role) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  req.role = role;
  next();
}

/** Admin only: editing and export. */
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const role = parseToken(bearer(req));
  if (role !== "admin") {
    res.status(role ? 403 : 401).json({ error: role ? "forbidden" : "unauthorized" });
    return;
  }
  req.role = role;
  next();
}
