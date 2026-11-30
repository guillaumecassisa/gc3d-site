import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { env, isConfigured } from "@/lib/env";
import { logger } from "@/lib/logger";
import { hashIp } from "@/server/audit";
import { consumeRateLimit } from "@/server/rate-limit";
import { getSetting } from "@/features/settings/service";
import { MODEL_PATHNAME_RE } from "@/lib/storage/private-files";

/**
 * Délivre un jeton d'envoi direct (navigateur → stockage privé) pour un modèle
 * 3D. Le fichier ne transite pas par nos fonctions (limite de taille), mais :
 * dossier, extension, taille et type sont imposés ici, et le contenu réel est
 * contrôlé côté serveur à la soumission du formulaire.
 */
export async function POST(request: Request): Promise<Response> {
  if (!isConfigured.storage) {
    return Response.json({ error: "Dépôt de fichiers indisponible." }, { status: 503 });
  }
  const body = (await request.json()) as HandleUploadBody;
  try {
    const json = await handleUpload({
      body,
      request,
      token: env.BLOB_READ_WRITE_TOKEN,
      onBeforeGenerateToken: async (pathname) => {
        if (!MODEL_PATHNAME_RE.test(pathname)) throw new Error("Nom de fichier refusé.");
        const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
        const limit = await consumeRateLimit(`model-upload:${hashIp(ip) ?? "unknown"}`, 10, 3600);
        if (!limit.allowed) throw new Error("Trop d'envois. Réessayez plus tard.");
        const { maxUploadMb } = await getSetting("commerce");
        return {
          allowedContentTypes: ["application/octet-stream"],
          maximumSizeInBytes: maxUploadMb * 1024 * 1024,
          addRandomSuffix: true,
          allowOverwrite: false,
          validUntil: Date.now() + 15 * 60 * 1000,
        };
      },
      // Enregistrement fait à la soumission du formulaire (contrôle du contenu).
      onUploadCompleted: async () => {},
    });
    return Response.json(json);
  } catch (error) {
    logger.warn("Envoi de modèle refusé", { error: error instanceof Error ? error.message : "inconnue" });
    return Response.json({ error: error instanceof Error ? error.message : "Envoi refusé." }, { status: 400 });
  }
}
