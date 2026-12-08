/** Supabase over plain fetch: password sign-in (Auth) and the one JSON document that holds the tree (REST). */
const URL_BASE = ((import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "").replace(/\/$/, "");
const ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? "";
export const ADMIN_EMAIL = ((import.meta.env.VITE_ADMIN_EMAIL as string | undefined) ?? "").toLowerCase();
export const FAMILY_EMAIL = ((import.meta.env.VITE_FAMILY_EMAIL as string | undefined) ?? "").toLowerCase();
/** A third account that may edit only one branch of the tree (see supabase/branch-editor.sql). */
export const BRANCH_EMAIL = ((import.meta.env.VITE_BRANCH_EMAIL as string | undefined) ?? "sergey@rodoslovnaya.example").toLowerCase();
/** The person whose descendants that account may edit: Анна Митрофановна Четверикова (Фомцова). */
export const BRANCH_ROOT = "@I600008@";
/** The branch editor is always this person (Сергей Борисенков): he is never asked "who are you". */
export const BRANCH_ME = "@I600036@";
export const configured = Boolean(URL_BASE && ANON_KEY && ADMIN_EMAIL && FAMILY_EMAIL);

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init: RequestInit, token?: string): Promise<T> {
  if (!configured) throw new ApiError(0, "Сервер ещё не настроен. Откройте демо.");
  const headers: Record<string, string> = { apikey: ANON_KEY, ...(init.headers as Record<string, string> | undefined) };
  headers.Authorization = `Bearer ${token ?? ANON_KEY}`;
  if (init.body) headers["Content-Type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(`${URL_BASE}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, "Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.");
  }
  if (!res.ok) {
    let msg = res.statusText;
    try {
      const j = (await res.json()) as { message?: string; error_description?: string; msg?: string };
      msg = j.message ?? j.error_description ?? j.msg ?? msg;
    } catch {
      /* keep status text */
    }
    throw new ApiError(res.status, msg);
  }
  const text = await res.text(); // writes with return=minimal answer 201/204 with an empty body
  return (text ? JSON.parse(text) : undefined) as T;
}

export type AuthResult = { access_token: string; refresh_token: string; expires_in: number; user: { email: string } };

export const signIn = (email: string, password: string) =>
  call<AuthResult>("/auth/v1/token?grant_type=password", { method: "POST", body: JSON.stringify({ email, password }) });

export const refreshSession = (refreshToken: string) =>
  call<AuthResult>("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: JSON.stringify({ refresh_token: refreshToken }) });

export async function readTree<T>(token: string): Promise<{ value: T; updatedAt: string } | null> {
  const rows = await call<{ value: T; updated_at: string }[]>("/rest/v1/rodoslovnaya_state?key=eq.tree&select=value,updated_at", { method: "GET" }, token);
  return rows[0] ? { value: rows[0].value, updatedAt: rows[0].updated_at } : null;
}

/** Save the tree only if nobody saved since we read it (`prev` = the updated_at we read). Throws 409 on a clash. */
export async function writeTreeIf(token: string, tree: unknown, prev: string): Promise<string> {
  const rows = await call<{ updated_at: string }[]>(
    `/rest/v1/rodoslovnaya_state?key=eq.tree&updated_at=eq.${encodeURIComponent(prev)}&select=updated_at`,
    { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ value: tree, updated_at: new Date().toISOString() }) },
    token,
  );
  if (!rows?.length) throw new ApiError(409, "conflict");
  return rows[0].updated_at;
}

export async function writeTree(token: string, tree: unknown): Promise<void> {
  await call<void>(
    "/rest/v1/rodoslovnaya_state?on_conflict=key",
    {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ key: "tree", value: tree, updated_at: new Date().toISOString() }),
    },
    token,
  );
}

/** Save text as a file on the phone (share sheet / downloads). */
export function saveTextFile(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ---------- change history and family notes ----------
export type HistoryRow = {
  id: number;
  actor: string;
  summary: string;
  person_id: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  created_at: string;
  reverted: boolean;
};

export async function addHistory(token: string, row: { actor: string; summary: string; person_id: string | null; before: unknown; after: unknown }): Promise<void> {
  await call<void>("/rest/v1/rodoslovnaya_history", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(row) }, token);
}
export const listHistory = (token: string, limit = 150) =>
  call<HistoryRow[]>(`/rest/v1/rodoslovnaya_history?order=created_at.desc&limit=${limit}&select=*`, { method: "GET" }, token);
export async function markReverted(token: string, id: number): Promise<void> {
  await call<void>(`/rest/v1/rodoslovnaya_history?id=eq.${id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ reverted: true }) }, token);
}

export type NoteRow = { id: string; person_id: string; author: string; body: string; created_at: string; hidden: boolean };
export async function addNote(token: string, row: { person_id: string; author: string; body: string }): Promise<void> {
  await call<void>("/rest/v1/rodoslovnaya_notes", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(row) }, token);
}
export const listNotes = (token: string, personId: string) =>
  call<NoteRow[]>(`/rest/v1/rodoslovnaya_notes?person_ids=cs.${encodeURIComponent(`{"${personId}"}`)}&hidden=eq.false&order=created_at.asc&select=*`, { method: "GET" }, token);
export async function hideNote(token: string, id: string): Promise<void> {
  await call<void>(`/rest/v1/rodoslovnaya_notes?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ hidden: true }) }, token);
}

// ---------- photos (private storage bucket + a table with captions) ----------
export type PhotoRow = { id: string; person_id: string | null; person_ids: string[]; place: string; album: string; path: string; thumb_path: string; caption: string; year: string; author: string; created_at: string };

export async function uploadPhotoFile(token: string, path: string, blob: Blob): Promise<void> {
  if (!configured) throw new ApiError(0, "Сервер ещё не настроен.");
  let res: Response;
  try {
    res = await fetch(`${URL_BASE}/storage/v1/object/photos/${path}`, {
      method: "POST",
      headers: { apikey: ANON_KEY, Authorization: `Bearer ${token}`, "Content-Type": "image/jpeg", "x-upsert": "false" },
      body: blob,
    });
  } catch {
    throw new ApiError(0, "Нет связи с сервером. Проверьте интернет.");
  }
  if (!res.ok) throw new ApiError(res.status, res.status === 413 ? "Фото слишком большое" : "Не удалось загрузить фото");
}

const blobCache = new Map<string, string>();
/** Download a private photo and give back a local URL for <img>. Cached for the session. */
export async function photoUrl(token: string, path: string): Promise<string> {
  const hit = blobCache.get(path);
  if (hit) return hit;
  const res = await fetch(`${URL_BASE}/storage/v1/object/authenticated/photos/${path}`, { headers: { apikey: ANON_KEY, Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new ApiError(res.status, "Не удалось открыть фото");
  const url = URL.createObjectURL(await res.blob());
  blobCache.set(path, url);
  return url;
}

export async function addPhotoRow(token: string, row: Pick<PhotoRow, "person_id" | "person_ids" | "place" | "album" | "path" | "thumb_path" | "caption" | "year" | "author">): Promise<void> {
  await call<void>("/rest/v1/rodoslovnaya_photos", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(row) }, token);
}
export const listPhotos = (token: string, personId: string) =>
  call<PhotoRow[]>(`/rest/v1/rodoslovnaya_photos?person_id=eq.${encodeURIComponent(personId)}&hidden=eq.false&order=created_at.asc&select=*`, { method: "GET" }, token);
export async function updatePhoto(token: string, id: string, p: { caption: string; year: string; place: string; album: string; person_ids: string[] }): Promise<void> {
  await call<void>(`/rest/v1/rodoslovnaya_photos?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ...p, person_id: p.person_ids[0] ?? null }) }, token);
}
export async function setPhotoPeople(token: string, id: string, ids: string[]): Promise<void> {
  await call<void>(`/rest/v1/rodoslovnaya_photos?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ person_ids: ids, person_id: ids[0] ?? null }) }, token);
}
export async function hidePhoto(token: string, id: string): Promise<void> {
  await call<void>(`/rest/v1/rodoslovnaya_photos?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ hidden: true }) }, token);
}
export async function listAlbumNames(token: string): Promise<string[]> {
  const rows = await call<{ album: string }[]>("/rest/v1/rodoslovnaya_photos?hidden=eq.false&select=album&limit=2000", { method: "GET" }, token);
  return [...new Set(rows.map((r) => r.album).filter(Boolean))];
}
export const listAllPhotos = (token: string) =>
  call<PhotoRow[]>("/rest/v1/rodoslovnaya_photos?hidden=eq.false&order=created_at.desc&limit=1000&select=*", { method: "GET" }, token);
