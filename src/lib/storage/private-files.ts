import "server-only";
import { del, get } from "@vercel/blob";
import { env, isConfigured } from "@/lib/env";
import { AppError } from "@/lib/errors";

/**
 * Stockage privé des fichiers clients (Vercel Blob, accès « private ») :
 * aucun fichier n'est lisible sans passer par une route serveur qui vérifie
 * les droits. Les noms internes sont aléatoires.
 */
export function assertStorageConfigured() {
  if (!isConfigured.storage) {
    throw new AppError(
      "NOT_CONFIGURED",
      "Le dépôt de fichiers n'est pas encore disponible. Contactez-nous directement.",
    );
  }
}

/** Lit un fichier privé en mémoire, en refusant tout dépassement de taille. */
export async function readPrivateFile(
  pathname: string,
  maxBytes: number,
): Promise<{ bytes: Uint8Array; contentType: string }> {
  assertStorageConfigured();
  const res = await get(pathname, { access: "private", useCache: false, token: env.BLOB_READ_WRITE_TOKEN });
  if (!res || res.statusCode !== 200) throw new AppError("NOT_FOUND", "Fichier introuvable. Réessayez l'envoi.");
  if (res.blob.size > maxBytes) throw new AppError("VALIDATION", "Fichier trop volumineux.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = res.stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new AppError("VALIDATION", "Fichier trop volumineux.");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.byteLength;
  }
  return { bytes, contentType: res.blob.contentType };
}

export async function streamPrivateFile(pathname: string) {
  assertStorageConfigured();
  const res = await get(pathname, { access: "private", token: env.BLOB_READ_WRITE_TOKEN });
  if (!res || res.statusCode !== 200) return null;
  return res;
}

export async function deletePrivateFile(pathname: string) {
  if (!isConfigured.storage) return;
  await del(pathname, { token: env.BLOB_READ_WRITE_TOKEN });
}

/** Dossier réservé aux dépôts anonymes de modèles 3D. */
export const MODEL_UPLOAD_PREFIX = "devis-3d/";
export const MODEL_PATHNAME_RE = /^devis-3d\/[A-Za-z0-9-]{8,120}\.(stl|obj|3mf)$/;
