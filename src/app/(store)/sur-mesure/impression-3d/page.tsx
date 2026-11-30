import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/card";
import { Print3dForm, type MaterialOption } from "@/components/print3d/print3d-form";
import { getSetting } from "@/features/settings/service";
import { isConfigured } from "@/lib/env";

export const metadata: Metadata = {
  title: "Faire imprimer mon modèle 3D",
  description:
    "Envoyez votre fichier STL, OBJ ou 3MF, visualisez la pièce et ses dimensions, choisissez PLA ou PETG et recevez un devis de l'atelier.",
  alternates: { canonical: "/sur-mesure/impression-3d" },
};

/** Propriétés générales des matières proposées (texte administrable plus tard). */
const MATERIALS: MaterialOption[] = [
  {
    slug: "pla",
    name: "PLA",
    description: "Rigide, rendu net, large choix de couleurs. Idéal pour la décoration et les objets du quotidien.",
  },
  {
    slug: "petg",
    name: "PETG",
    description: "Plus résistant aux chocs, à l'humidité et à la chaleur. Adapté aux pièces fonctionnelles.",
  },
];

export default async function Print3dPage() {
  const { maxUploadMb } = await getSetting("commerce");
  return (
    <div className="container-gc max-w-5xl py-12 sm:py-16">
      <nav aria-label="Fil d'Ariane" className="text-muted-foreground mb-4 text-sm">
        <ol className="flex gap-2">
          <li>
            <Link href="/" className="hover:text-foreground">
              Accueil
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link href="/sur-mesure" className="hover:text-foreground">
              Sur mesure
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li aria-current="page" className="text-foreground">
            Impression 3D
          </li>
        </ol>
      </nav>
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Faire imprimer mon modèle 3D</h1>
      <p className="text-muted-foreground mt-3 max-w-2xl">
        Déposez votre fichier : vous voyez la pièce en 3D et ses dimensions immédiatement. Choisissez la matière, puis
        l&apos;atelier vous envoie un devis après vérification.
      </p>
      <div className="mt-10">
        {isConfigured.storage ? (
          <Print3dForm materials={MATERIALS} maxUploadMb={maxUploadMb} />
        ) : (
          <Alert tone="warning">
            Le dépôt de fichiers n&apos;est pas encore activé.{" "}
            <Link href="/contact?objet=projet&technologie=impression-3d" className="font-semibold underline">
              Décrivez votre projet par message
            </Link>
            .
          </Alert>
        )}
      </div>
    </div>
  );
}
