import { badRequest } from "./errors";

// Only server-defined fields may be searched. Combine this predicate with the role scope.
export function listQuery(request: Request, fields: string[], facet: string) {
  const params = new URL(request.url).searchParams;
  const term = params.get("q")?.trim() ?? "";
  const value = params.get("filter") ?? "";
  const page = Number(params.get("page") ?? "0");
  if (!Number.isSafeInteger(page) || page < 0 || page > 100000 || term.length > 120 || value.length > 80) {
    throw badRequest("Invalid list filters.");
  }
  const match: Record<string, unknown> = {};
  if (term) {
    const literal = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    match.$or = fields.map(field => ({ [field]: { $regex: literal, $options: "i" } }));
  }
  if (value) match[facet] = value;
  const size = 30;
  return { match, skip: page * size, size };
}
