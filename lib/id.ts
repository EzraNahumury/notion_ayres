import { randomBytes } from "node:crypto";

// Short, URL-safe id with optional prefix. 12 hex chars = 48 bits
// — cukup untuk skala board internal, tetap muat di VARCHAR(36).
export function newId(prefix = "id"): string {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}
