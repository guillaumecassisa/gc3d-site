import type { QuoteRequestStatus } from "@/generated/prisma/enums";

export const REQUEST_STATUS: Record<
  QuoteRequestStatus,
  { label: string; variant: "accent" | "warning" | "success" | "neutral" | "danger" }
> = {
  NEW: { label: "Nouvelle", variant: "accent" },
  IN_REVIEW: { label: "En étude", variant: "warning" },
  WAITING_CUSTOMER: { label: "Attente client", variant: "warning" },
  QUOTED: { label: "Devis envoyé", variant: "success" },
  CLOSED: { label: "Close", variant: "neutral" },
  SPAM: { label: "Indésirable", variant: "danger" },
};
