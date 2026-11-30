import { db } from "@/lib/db/client";
import { getCurrentUser } from "@/lib/auth/session";
import { hasPermission } from "@/lib/permissions";
import { streamPrivateFile } from "@/lib/storage/private-files";

/**
 * Téléchargement d'un fichier privé : personnel autorisé (files:read) ou
 * propriétaire du fichier. Chaque accès est journalisé (FileAccess).
 */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return new Response("Non authentifié", { status: 401 });

  const file = await db.uploadedFile.findUnique({ where: { id } });
  if (!file || file.status !== "READY" || file.visibility !== "PRIVATE")
    return new Response("Introuvable", { status: 404 });
  const allowed = hasPermission(user.role, "files:read") || (file.ownerUserId !== null && file.ownerUserId === user.id);
  if (!allowed) return new Response("Introuvable", { status: 404 });

  const res = await streamPrivateFile(file.storageKey);
  if (!res) return new Response("Introuvable", { status: 404 });

  const download = new URL(request.url).searchParams.get("download") === "1";
  await db.fileAccess.create({ data: { fileId: file.id, userId: user.id, action: download ? "DOWNLOAD" : "PREVIEW" } });

  const safeName = file.originalName.replace(/[^\w.\- ]+/g, "_");
  return new Response(res.stream, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safeName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
