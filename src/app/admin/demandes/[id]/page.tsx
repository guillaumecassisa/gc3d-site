import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Download } from "lucide-react";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RemoteModelViewer } from "@/components/print3d/remote-model-viewer";
import { requireStaffPage } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { hasPermission } from "@/lib/permissions";
import { REQUEST_STATUS } from "../status";
import { RequestStatusSelect } from "./status-select";

export const metadata = { title: "Demande de devis" };

type Details = {
  color?: string;
  qualityLabel?: string;
  analysis?: { sizeMm: { x: number; y: number; z: number }; volumeMm3: number; triangles: number };
  analysisSource?: "server" | "client";
  exceedsStandardPlate?: boolean;
};

const fmt = (n: number, d = 1) => n.toLocaleString("fr-FR", { maximumFractionDigits: d });

export default async function QuoteRequestPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const user = await requireStaffPage("quotes:read", "/admin/demandes");
  const { id } = await params;
  const r = await db.quoteRequest.findUnique({
    where: { id },
    include: { files: { where: { status: "READY" } }, technology: { select: { name: true } } },
  });
  if (!r) notFound();
  const d = (r.details ?? {}) as Details;
  const model = r.files.find((f) => ["stl", "obj", "3mf"].includes(f.extension));
  const canFiles = hasPermission(user.role, "files:read");

  return (
    <div className="grid max-w-5xl gap-6">
      <Link href="/admin/demandes" className="text-muted-foreground hover:text-foreground text-sm">
        ← Demandes
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{r.reference}</h1>
          <p className="text-muted-foreground text-sm">
            {r.technology?.name ?? "Demande"} · reçue le {r.createdAt.toLocaleString("fr-FR")}
          </p>
        </div>
        <Badge variant={REQUEST_STATUS[r.status].variant}>{REQUEST_STATUS[r.status].label}</Badge>
      </div>

      {model && canFiles ? (
        <div className="grid gap-3">
          <RemoteModelViewer fileId={model.id} name={model.originalName} />
          <a
            href={`/api/files/${model.id}?download=1`}
            className="bg-background hover:bg-muted inline-flex w-fit items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold"
          >
            <Download className="size-4" aria-hidden />
            Télécharger {model.originalName} ({fmt(model.sizeBytes / 1024 / 1024)} Mo)
          </a>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Projet</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-2 text-sm sm:grid-cols-[9rem_1fr]">
              <dt className="text-muted-foreground">Matière</dt>
              <dd className="font-medium">{r.material ?? "—"}</dd>
              <dt className="text-muted-foreground">Couleur</dt>
              <dd>{d.color ?? "—"}</dd>
              <dt className="text-muted-foreground">Quantité</dt>
              <dd>{r.quantity}</dd>
              <dt className="text-muted-foreground">Qualité</dt>
              <dd>{d.qualityLabel ?? "—"}</dd>
              {d.analysis ? (
                <>
                  <dt className="text-muted-foreground">Dimensions</dt>
                  <dd>
                    {fmt(d.analysis.sizeMm.x)} × {fmt(d.analysis.sizeMm.y)} × {fmt(d.analysis.sizeMm.z)} mm
                  </dd>
                  <dt className="text-muted-foreground">Volume modèle</dt>
                  <dd>{fmt(d.analysis.volumeMm3 / 1000, 2)} cm³</dd>
                  <dt className="text-muted-foreground">Triangles</dt>
                  <dd>
                    {d.analysis.triangles.toLocaleString("fr-FR")}{" "}
                    <span className="text-muted-foreground text-xs">
                      (analyse {d.analysisSource === "server" ? "serveur" : "navigateur, indicative"})
                    </span>
                  </dd>
                </>
              ) : null}
            </dl>
            {d.exceedsStandardPlate ? (
              <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
                Dépasse le plateau standard (256 mm) : vérifier la faisabilité.
              </p>
            ) : null}
            <p className="bg-muted mt-4 rounded-lg p-3 text-sm whitespace-pre-line">{r.description}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Client</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <dl className="grid gap-2 text-sm sm:grid-cols-[9rem_1fr]">
              <dt className="text-muted-foreground">Nom</dt>
              <dd className="font-medium">
                {r.firstName} {r.lastName}
              </dd>
              <dt className="text-muted-foreground">E-mail</dt>
              <dd>
                <a
                  className="underline underline-offset-4"
                  href={`mailto:${r.email}?subject=${encodeURIComponent(`Votre demande ${r.reference}`)}`}
                >
                  {r.email}
                </a>
              </dd>
              {r.phone ? (
                <>
                  <dt className="text-muted-foreground">Téléphone</dt>
                  <dd>{r.phone}</dd>
                </>
              ) : null}
              {r.company ? (
                <>
                  <dt className="text-muted-foreground">Entreprise</dt>
                  <dd>{r.company}</dd>
                </>
              ) : null}
            </dl>
            {hasPermission(user.role, "quotes:write") ? <RequestStatusSelect id={r.id} status={r.status} /> : null}
            <p className="text-muted-foreground text-xs">
              L&apos;éditeur de devis (lignes, prix, envoi, acceptation et paiement) arrive avec le module Devis.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
