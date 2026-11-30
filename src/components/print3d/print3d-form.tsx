"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { upload } from "@vercel/blob/client";
import { AlertTriangle, Box, CheckCircle2, FileUp, Loader2, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/card";
import { Field, Input, Textarea, describedBy } from "@/components/ui/form-controls";
import { exceedsStandardPlate, formatFromName, STANDARD_PLATE_MM } from "@/features/print3d/analysis";
import { submitPrint3dRequest } from "@/features/print3d/actions";
import { PRINT_QUALITIES, print3dRequestSchema, type Print3dRequestInput } from "@/features/print3d/schema";
import { cn } from "@/lib/utils";
import { loadModelFile, type LoadedModel } from "./load-model";

const ModelViewer = dynamic(() => import("./model-viewer").then((m) => m.ModelViewer), {
  ssr: false,
  loading: () => (
    <div className="text-muted-foreground grid h-full place-items-center text-sm">Chargement de l&apos;aperçu…</div>
  ),
});

export type MaterialOption = { slug: "pla" | "petg"; name: string; description: string };

const fmt = (n: number, d = 1) => n.toLocaleString("fr-FR", { maximumFractionDigits: d });
const formatSize = (b: number) => (b < 1024 * 1024 ? `${fmt(b / 1024, 0)} Ko` : `${fmt(b / 1024 / 1024)} Mo`);

type FormValues = Omit<Print3dRequestInput, "file" | "clientAnalysis">;

export function Print3dForm({ materials, maxUploadMb }: { materials: MaterialOption[]; maxUploadMb: number }) {
  const [file, setFile] = useState<File | null>(null);
  const [model, setModel] = useState<LoadedModel | null>(null);
  const [loadingModel, setLoadingModel] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [resetSignal, setResetSignal] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [reference, setReference] = useState<string | null | undefined>(undefined);
  const [pending, start] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(print3dRequestSchema.omit({ file: true, clientAnalysis: true })),
    defaultValues: {
      material: "pla",
      color: "",
      quantity: 1,
      quality: "standard",
      instructions: "",
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      company: "",
      website: "",
      renderedAt: 0,
    },
  });
  const { errors } = form.formState;
  // Horodatage anti-robots posé au montage (jamais pendant le prérendu).
  useEffect(() => form.setValue("renderedAt", Date.now()), [form]);
  const material = useWatch({ control: form.control, name: "material" });

  async function handleFile(f: File | undefined) {
    if (!f) return;
    setFileError(null);
    setModel(null);
    setFile(null);
    if (!formatFromName(f.name)) return setFileError("Format non pris en charge. Formats acceptés : STL, OBJ, 3MF.");
    if (f.size > maxUploadMb * 1024 * 1024) return setFileError(`Fichier trop volumineux (maximum ${maxUploadMb} Mo).`);
    setLoadingModel(true);
    try {
      const loaded = await loadModelFile(f);
      setFile(f);
      setModel(loaded);
    } catch {
      setFileError("Impossible de lire ce fichier. Vérifiez qu'il s'agit d'un modèle 3D valide.");
    } finally {
      setLoadingModel(false);
    }
  }

  const onSubmit = form.handleSubmit((values) => {
    if (!file || !model) {
      setFileError("Ajoutez votre fichier 3D.");
      document.getElementById("fichier")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setServerError(null);
    start(async () => {
      try {
        setProgress(0);
        const blob = await upload(`devis-3d/${crypto.randomUUID()}.${model.format}`, file, {
          access: "private",
          handleUploadUrl: "/api/uploads/model",
          contentType: "application/octet-stream",
          multipart: file.size > 8 * 1024 * 1024,
          onUploadProgress: ({ percentage }) => setProgress(Math.round(percentage)),
        });
        const res = await submitPrint3dRequest({
          ...values,
          file: { pathname: blob.pathname, originalName: file.name, sizeBytes: file.size },
          clientAnalysis: model.analysis,
        });
        if (res.ok) {
          setReference(res.data.reference);
          window.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }
        if (res.fieldErrors) {
          for (const [k, v] of Object.entries(res.fieldErrors))
            if (v?.[0]) form.setError(k as keyof FormValues, { message: v[0] });
        }
        setServerError(res.message);
      } catch (e) {
        setServerError(
          e instanceof Error && e.message
            ? `Envoi du fichier impossible : ${e.message}`
            : "Envoi du fichier impossible. Réessayez.",
        );
      } finally {
        setProgress(null);
      }
    });
  });

  if (reference !== undefined) {
    return (
      <Alert tone="success" className="flex items-start gap-3 p-6">
        <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden />
        <div>
          <p className="font-semibold">Demande envoyée{reference ? ` — référence ${reference}` : ""}</p>
          <p className="mt-1">
            L&apos;atelier vérifie votre modèle et vous adresse un devis par e-mail. Aucun paiement n&apos;est demandé à
            ce stade.
          </p>
          <Link href="/" className="mt-3 inline-block font-semibold underline underline-offset-4">
            Retour à l&apos;accueil
          </Link>
        </div>
      </Alert>
    );
  }

  const tooBig = model ? exceedsStandardPlate(model.analysis.sizeMm) : false;

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-10">
      {serverError ? <Alert tone="error">{serverError}</Alert> : null}

      {/* 1. Fichier */}
      <section aria-labelledby="etape-fichier" className="grid gap-4">
        <StepTitle id="etape-fichier" n={1} title="Votre fichier 3D" />
        {!model ? (
          <div
            id="fichier"
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              void handleFile(e.dataTransfer.files[0]);
            }}
            className={cn(
              "grid place-items-center gap-3 rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors",
              dragOver ? "border-gc-orange bg-gc-orange-soft" : "border-foreground/15 bg-muted",
            )}
          >
            {loadingModel ? (
              <Loader2 className="size-8 animate-spin" aria-hidden />
            ) : (
              <FileUp className="size-8" aria-hidden />
            )}
            <div>
              <p className="font-semibold">{loadingModel ? "Lecture du modèle…" : "Déposez votre fichier ici"}</p>
              <p className="text-muted-foreground mt-1 text-sm">STL, OBJ ou 3MF — {maxUploadMb} Mo maximum</p>
            </div>
            <Button type="button" variant="primary" onClick={() => inputRef.current?.click()} disabled={loadingModel}>
              Choisir un fichier
            </Button>
            <input
              ref={inputRef}
              type="file"
              accept=".stl,.obj,.3mf"
              className="sr-only"
              aria-label="Fichier 3D (STL, OBJ ou 3MF)"
              onChange={(e) => void handleFile(e.target.files?.[0])}
            />
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[1fr_17rem]">
            <div className="relative h-[22rem] overflow-hidden rounded-2xl border sm:h-[28rem]">
              <ModelViewer geometry={model.geometry} resetSignal={resetSignal} />
              <div className="absolute top-3 right-3 flex gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => setResetSignal((n) => n + 1)}>
                  <RotateCcw aria-hidden />
                  Recentrer
                </Button>
              </div>
              <p className="bg-background/80 text-muted-foreground pointer-events-none absolute bottom-3 left-3 rounded-md px-2 py-1 text-xs">
                Glisser pour tourner · molette ou pincer pour zoomer · grille de 10 mm
              </p>
            </div>
            <aside className="grid content-start gap-4 rounded-2xl border p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-semibold">
                    <Box className="size-4 shrink-0" aria-hidden />
                    <span className="truncate">{file?.name}</span>
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {model.format.toUpperCase()} · {formatSize(file?.size ?? 0)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setModel(null);
                    setFile(null);
                  }}
                  className="hover:bg-muted rounded-md p-1"
                  aria-label="Changer de fichier"
                >
                  <X className="size-4" />
                </button>
              </div>
              <dl className="grid gap-3 text-sm">
                <div>
                  <dt className="text-muted-foreground">Dimensions (L × l × h)</dt>
                  <dd className="text-lg font-semibold">
                    {fmt(model.analysis.sizeMm.x)} × {fmt(model.analysis.sizeMm.y)} × {fmt(model.analysis.sizeMm.z)} mm
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Volume du modèle</dt>
                  <dd className="font-medium">{fmt(model.analysis.volumeMm3 / 1000, 2)} cm³</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Triangles</dt>
                  <dd className="font-medium">{model.analysis.triangles.toLocaleString("fr-FR")}</dd>
                </div>
              </dl>
              {tooBig ? (
                <p className="flex gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
                  <AlertTriangle className="size-4 shrink-0" aria-hidden />
                  La pièce dépasse {STANDARD_PLATE_MM} mm : l&apos;atelier vérifiera la faisabilité (impression en
                  plusieurs parties possible).
                </p>
              ) : null}
              <p className="text-muted-foreground text-xs">
                Valeurs indicatives, en considérant que le fichier est en millimètres. Le volume ne correspond pas à la
                matière consommée (remplissage, parois, supports).
              </p>
            </aside>
          </div>
        )}
        {fileError ? (
          <p role="alert" className="text-destructive text-sm">
            {fileError}
          </p>
        ) : null}
      </section>

      {/* 2. Caractéristiques */}
      <section aria-labelledby="etape-options" className="grid gap-5">
        <StepTitle id="etape-options" n={2} title="Matière et options" />
        <fieldset className="grid gap-3">
          <legend className="mb-1 text-sm font-medium">Matière</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {materials.map((m) => (
              <label
                key={m.slug}
                className={cn(
                  "has-[:focus-visible]:ring-ring flex cursor-pointer gap-3 rounded-xl border p-4 transition-colors has-[:focus-visible]:ring-2",
                  material === m.slug ? "border-gc-orange bg-gc-orange-soft" : "hover:bg-muted",
                )}
              >
                <input
                  type="radio"
                  value={m.slug}
                  className="mt-1 size-4 accent-[var(--gc-orange)]"
                  {...form.register("material")}
                />
                <span>
                  <span className="block font-semibold">{m.name}</span>
                  <span className="text-muted-foreground block text-sm">{m.description}</span>
                </span>
              </label>
            ))}
          </div>
          {errors.material ? (
            <p role="alert" className="text-destructive text-sm">
              {errors.material.message}
            </p>
          ) : null}
        </fieldset>

        <div className="grid gap-5 sm:grid-cols-3">
          <Field id="color" label="Couleur" required hint="Ex. : noir, blanc, orange…" error={errors.color?.message}>
            <Input
              id="color"
              aria-invalid={!!errors.color}
              aria-describedby={describedBy("color", errors.color?.message, "Ex. : noir, blanc, orange…")}
              {...form.register("color")}
            />
          </Field>
          <Field id="quantity" label="Quantité" required error={errors.quantity?.message}>
            <Input
              id="quantity"
              type="number"
              min={1}
              max={1000}
              inputMode="numeric"
              aria-invalid={!!errors.quantity}
              {...form.register("quantity")}
            />
          </Field>
          <Field id="quality" label="Qualité" required>
            <select
              id="quality"
              className="border-input bg-background h-11 w-full rounded-lg border px-3 text-base sm:text-sm"
              {...form.register("quality")}
            >
              {Object.entries(PRINT_QUALITIES).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field
          id="instructions"
          label="Instructions"
          hint="Usage de la pièce, contraintes, finition souhaitée, délai…"
          error={errors.instructions?.message}
        >
          <Textarea id="instructions" rows={4} {...form.register("instructions")} />
        </Field>
      </section>

      {/* 3. Coordonnées */}
      <section aria-labelledby="etape-contact" className="grid gap-5">
        <StepTitle id="etape-contact" n={3} title="Vos coordonnées" />
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="firstName" label="Prénom" required error={errors.firstName?.message}>
            <Input
              id="firstName"
              autoComplete="given-name"
              aria-invalid={!!errors.firstName}
              {...form.register("firstName")}
            />
          </Field>
          <Field id="lastName" label="Nom" required error={errors.lastName?.message}>
            <Input
              id="lastName"
              autoComplete="family-name"
              aria-invalid={!!errors.lastName}
              {...form.register("lastName")}
            />
          </Field>
          <Field id="email" label="E-mail" required error={errors.email?.message}>
            <Input
              id="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              aria-invalid={!!errors.email}
              {...form.register("email")}
            />
          </Field>
          <Field id="phone" label="Téléphone" hint="Facultatif" error={errors.phone?.message}>
            <Input id="phone" type="tel" autoComplete="tel" {...form.register("phone")} />
          </Field>
          <Field id="company" label="Entreprise" hint="Facultatif" className="sm:col-span-2">
            <Input id="company" autoComplete="organization" {...form.register("company")} />
          </Field>
        </div>

        <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label htmlFor="website">Site web</label>
          <input id="website" tabIndex={-1} autoComplete="off" {...form.register("website")} />
        </div>

        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-5 shrink-0 accent-[var(--gc-orange)]"
            {...form.register("consent")}
          />
          <span>
            J&apos;accepte que mes informations et mon fichier soient utilisés pour étudier ma demande, conformément à
            la{" "}
            <Link href="/legal/confidentialite" className="underline underline-offset-4">
              politique de confidentialité
            </Link>
            . Le fichier reste privé.
          </span>
        </label>
        {errors.consent ? (
          <p role="alert" className="text-destructive -mt-3 text-sm">
            {errors.consent.message}
          </p>
        ) : null}
      </section>

      <div className="grid gap-3">
        {progress !== null ? (
          <div className="grid gap-1" aria-live="polite">
            <div className="bg-muted h-2 overflow-hidden rounded-full">
              <div className="bg-gc-orange h-full transition-[width]" style={{ width: `${progress}%` }} />
            </div>
            <p className="text-muted-foreground text-xs">Envoi du fichier : {progress} %</p>
          </div>
        ) : null}
        <Button type="submit" variant="accent" size="lg" disabled={pending || loadingModel} className="sm:w-fit">
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          Demander mon devis
        </Button>
        <p className="text-muted-foreground text-xs">
          Le prix final est validé par l&apos;atelier après examen de votre modèle.
        </p>
      </div>
    </form>
  );
}

function StepTitle({ id, n, title }: { id: string; n: number; title: string }) {
  return (
    <h2 id={id} className="flex items-center gap-3 text-lg font-semibold">
      <span className="bg-foreground text-background inline-flex size-7 items-center justify-center rounded-full text-sm">
        {n}
      </span>
      {title}
    </h2>
  );
}
