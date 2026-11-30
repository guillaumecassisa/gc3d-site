import { z } from "zod";

export const PRINT3D_MATERIALS = ["pla", "petg"] as const;

export const PRINT_QUALITIES = {
  standard: "Standard (couches de 0,20 mm)",
  fine: "Fine (couches de 0,12 mm)",
  draft: "Rapide (couches de 0,28 mm)",
} as const;

const analysisSchema = z.object({
  triangles: z.number().int().positive().max(50_000_000),
  sizeMm: z.object({
    x: z.number().nonnegative().max(100_000),
    y: z.number().nonnegative().max(100_000),
    z: z.number().nonnegative().max(100_000),
  }),
  volumeMm3: z.number().nonnegative(),
  surfaceMm2: z.number().nonnegative(),
});

const optionalText = (max: number) => z.string().trim().max(max).optional().default("");

export const print3dRequestSchema = z.object({
  file: z.object({
    pathname: z.string().max(200),
    originalName: z.string().trim().min(1).max(200),
    sizeBytes: z.number().int().positive(),
  }),
  /** Analyse faite dans le navigateur ; recalculée côté serveur pour les STL. */
  clientAnalysis: analysisSchema,
  material: z.enum(PRINT3D_MATERIALS, { error: "Choisissez une matière" }),
  color: z.string().trim().min(1, "Indiquez une couleur").max(60),
  quantity: z.coerce.number().int().min(1, "Minimum 1").max(1000, "Au-delà de 1000, contactez-nous"),
  quality: z.enum(Object.keys(PRINT_QUALITIES) as [keyof typeof PRINT_QUALITIES, ...(keyof typeof PRINT_QUALITIES)[]]),
  instructions: optionalText(3000),
  firstName: z.string().trim().min(1, "Prénom requis").max(60),
  lastName: z.string().trim().min(1, "Nom requis").max(60),
  email: z.email("Adresse e-mail invalide").max(200),
  phone: z
    .string()
    .trim()
    .max(30)
    .refine((v) => v === "" || /^[+0-9 ().-]{6,30}$/.test(v), "Numéro invalide")
    .optional()
    .default(""),
  company: optionalText(120),
  consent: z.literal(true, { error: "Votre accord est nécessaire pour traiter la demande" }),
  website: z.string().max(0).optional().default(""),
  renderedAt: z.number().int().positive(),
});

export type Print3dRequestInput = z.input<typeof print3dRequestSchema>;
export type MeshAnalysisInput = z.infer<typeof analysisSchema>;
