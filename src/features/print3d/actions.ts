"use server";

import { headers } from "next/headers";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db/client";
import { env } from "@/lib/env";
import { AppError, runAction, type ActionResult } from "@/lib/errors";
import { sendEmail } from "@/lib/email/send";
import { getCurrentUser } from "@/lib/auth/session";
import {
  MODEL_PATHNAME_RE,
  assertStorageConfigured,
  deletePrivateFile,
  readPrivateFile,
} from "@/lib/storage/private-files";
import { hashIp } from "@/server/audit";
import { notifyStaff } from "@/server/notifications";
import { consumeRateLimit } from "@/server/rate-limit";
import { formatDocumentNumber, nextSequenceValue } from "@/server/sequences";
import { getSetting } from "@/features/settings/service";
import {
  analyzeTriangles,
  exceedsStandardPlate,
  formatFromName,
  parseStl,
  sniffModelFormat,
  type MeshAnalysis,
} from "./analysis";
import { PRINT_QUALITIES, print3dRequestSchema } from "./schema";

const MATERIAL_LABELS = { pla: "PLA", petg: "PETG" } as const;

/**
 * Demande de devis « Faire imprimer mon modèle 3D ».
 * Le fichier a été déposé directement dans le stockage privé ; on vérifie ici
 * son contenu réel (signature), on recalcule l'analyse pour les STL, puis on
 * enregistre la demande et le fichier en une transaction.
 */
export async function submitPrint3dRequest(input: unknown): Promise<ActionResult<{ reference: string | null }>> {
  return runAction(async () => {
    assertStorageConfigured();
    const data = print3dRequestSchema.parse(input);
    const h = await headers();
    const ipHash = hashIp(h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip"));

    const limit = await consumeRateLimit(`print3d:${ipHash ?? "unknown"}`, 5, 3600);
    if (!limit.allowed) throw new AppError("RATE_LIMITED", "Trop de demandes envoyées. Réessayez plus tard.");

    if (!MODEL_PATHNAME_RE.test(data.file.pathname)) throw new AppError("VALIDATION", "Fichier invalide.");
    // Robots : réponse neutre, fichier supprimé.
    if (data.website || Date.now() - data.renderedAt < 3000) {
      await deletePrivateFile(data.file.pathname).catch(() => {});
      return { reference: null };
    }
    if (await db.uploadedFile.findUnique({ where: { storageKey: data.file.pathname } })) {
      throw new AppError("CONFLICT", "Ce fichier a déjà été transmis.");
    }

    const { maxUploadMb } = await getSetting("commerce");
    const { bytes } = await readPrivateFile(data.file.pathname, maxUploadMb * 1024 * 1024);
    const declared = formatFromName(data.file.pathname);
    const detected = sniffModelFormat(bytes);
    if (!declared || detected !== declared) {
      await deletePrivateFile(data.file.pathname).catch(() => {});
      throw new AppError("VALIDATION", "Le contenu du fichier ne correspond pas à un modèle STL, OBJ ou 3MF valide.");
    }

    // STL : analyse serveur (fait foi). OBJ/3MF : analyse du navigateur, signalée comme telle.
    let analysis: MeshAnalysis = data.clientAnalysis;
    let analysisSource: "server" | "client" = "client";
    if (declared === "stl") {
      try {
        analysis = analyzeTriangles(parseStl(bytes));
        analysisSource = "server";
      } catch {
        await deletePrivateFile(data.file.pathname).catch(() => {});
        throw new AppError("VALIDATION", "Le fichier STL est illisible ou corrompu.");
      }
    }

    const user = await getCurrentUser();
    const technology = await db.technology.findUnique({ where: { code: "PRINTING_3D" }, select: { id: true } });
    const year = new Date().getFullYear();
    const details = {
      module: "PRINTING_3D",
      color: data.color,
      quality: data.quality,
      qualityLabel: PRINT_QUALITIES[data.quality],
      analysis,
      analysisSource,
      exceedsStandardPlate: exceedsStandardPlate(analysis.sizeMm),
    } satisfies Prisma.InputJsonValue;

    const request = await db.$transaction(async (tx) => {
      const n = await nextSequenceValue(tx, "quoteRequest", year);
      const reference = formatDocumentNumber("DDE", year, n);
      return tx.quoteRequest.create({
        data: {
          reference,
          source: "PRINTING_3D",
          userId: user?.id ?? null,
          firstName: data.firstName,
          lastName: data.lastName,
          email: data.email.toLowerCase(),
          phone: data.phone || null,
          company: data.company || null,
          technologyId: technology?.id ?? null,
          description: data.instructions || "Impression du modèle 3D fourni.",
          material: MATERIAL_LABELS[data.material],
          dimensions: `${analysis.sizeMm.x} × ${analysis.sizeMm.y} × ${analysis.sizeMm.z} mm`,
          quantity: data.quantity,
          details,
          consentAt: new Date(),
          files: {
            create: {
              storageKey: data.file.pathname,
              visibility: "PRIVATE",
              kind: "CUSTOMER_UPLOAD",
              status: "READY",
              originalName: data.file.originalName.slice(0, 200),
              mimeType: "application/octet-stream",
              extension: declared,
              sizeBytes: bytes.byteLength,
              ownerUserId: user?.id ?? null,
              meta: { analysis, analysisSource },
            },
          },
        },
        select: { id: true, reference: true },
      });
    });

    await notifyStaff({
      type: "QUOTE_REQUESTED",
      title: `Nouvelle demande d'impression 3D ${request.reference}`,
      body: `${data.firstName} ${data.lastName} — ${MATERIAL_LABELS[data.material]}, ${data.quantity} ex.`,
      link: `/admin/demandes/${request.id}`,
    });

    if (env.STAFF_NOTIFICATION_EMAIL) {
      await sendEmail({
        to: env.STAFF_NOTIFICATION_EMAIL,
        template: "staff-quote-request",
        subject: `[GC Studio] Demande d'impression 3D ${request.reference}`,
        blocks: [
          { type: "paragraph", text: `${data.firstName} ${data.lastName} (${data.email}) — ${data.file.originalName}` },
          {
            type: "paragraph",
            text: `${MATERIAL_LABELS[data.material]} ${data.color}, ${data.quantity} ex., ${PRINT_QUALITIES[data.quality]}`,
          },
          { type: "button", label: "Ouvrir la demande", href: `${env.APP_URL}/admin/demandes/${request.id}` },
        ],
        related: { type: "quoteRequest", id: request.id },
      });
    }
    await sendEmail({
      to: data.email,
      template: "quote-request-received",
      subject: `Demande ${request.reference} bien reçue`,
      blocks: [
        { type: "paragraph", text: `Bonjour ${data.firstName},` },
        {
          type: "paragraph",
          text: `Nous avons bien reçu votre modèle « ${data.file.originalName} » (${MATERIAL_LABELS[data.material]}, ${data.quantity} exemplaire(s)). L'atelier vérifie sa faisabilité et vous adresse un devis.`,
        },
        { type: "small", text: `Référence de votre demande : ${request.reference}` },
      ],
      related: { type: "quoteRequest", id: request.id },
      dedupeKey: `quote-request-ack:${request.id}`,
    });

    return { reference: request.reference };
  });
}
