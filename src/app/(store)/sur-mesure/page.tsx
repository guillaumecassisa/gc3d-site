import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Box, Layers, PenTool, Printer } from "lucide-react";

export const metadata: Metadata = {
  title: "Projets sur mesure",
  description: "Impression 3D à partir de votre fichier, gravure laser, découpe laser et impression UV sur mesure.",
  alternates: { canonical: "/sur-mesure" },
};

const OPTIONS = [
  {
    icon: Box,
    title: "Impression 3D de votre fichier",
    text: "Envoyez un STL, OBJ ou 3MF : aperçu 3D, dimensions et choix PLA / PETG.",
    href: "/sur-mesure/impression-3d",
    cta: "Déposer mon fichier",
  },
  {
    icon: PenTool,
    title: "Gravure laser",
    text: "Plaques, objets et cadeaux gravés à partir de votre texte ou logo.",
    href: "/contact?objet=projet&technologie=gravure-laser",
    cta: "Décrire mon projet",
  },
  {
    icon: Layers,
    title: "Découpe laser",
    text: "Formes, lettres et pièces découpées sur mesure.",
    href: "/contact?objet=projet&technologie=decoupe-laser",
    cta: "Décrire mon projet",
  },
  {
    icon: Printer,
    title: "Impression UV",
    text: "Impression couleur de vos visuels sur supports compatibles.",
    href: "/contact?objet=projet&technologie=impression-uv",
    cta: "Décrire mon projet",
  },
];

export default function SurMesurePage() {
  return (
    <div className="container-gc py-12 sm:py-16">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Projets sur mesure</h1>
      <p className="text-muted-foreground mt-3 max-w-2xl">
        Une pièce unique ou une petite série : choisissez votre technologie, l&apos;atelier étudie la faisabilité et
        vous adresse un devis.
      </p>
      <ul className="mt-10 grid gap-4 sm:grid-cols-2">
        {OPTIONS.map(({ icon: Icon, ...o }, i) => (
          <li key={o.title}>
            <Link
              href={o.href}
              className={`group flex h-full flex-col rounded-xl border p-6 shadow-[var(--shadow-card)] transition-shadow hover:shadow-[var(--shadow-card-hover)] ${i === 0 ? "border-gc-orange" : ""}`}
            >
              <span className="bg-muted mb-4 inline-flex size-12 items-center justify-center rounded-lg">
                <Icon className="size-6" />
              </span>
              <h2 className="text-lg font-semibold">{o.title}</h2>
              <p className="text-muted-foreground mt-2 flex-1 text-sm">{o.text}</p>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold">
                {o.cta}
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
