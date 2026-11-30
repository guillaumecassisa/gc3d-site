import Link from "next/link";
import { connection } from "next/server";
import { Badge } from "@/components/ui/card";
import { requireStaffPage } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { REQUEST_STATUS } from "./status";

export const metadata = { title: "Demandes de devis" };

export default async function QuoteRequestsPage() {
  await connection();
  await requireStaffPage("quotes:read", "/admin/demandes");
  const requests = await db.quoteRequest.findMany({
    where: { status: { not: "SPAM" } },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      reference: true,
      firstName: true,
      lastName: true,
      email: true,
      material: true,
      quantity: true,
      dimensions: true,
      status: true,
      createdAt: true,
      technology: { select: { name: true } },
    },
  });

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-bold tracking-tight">Demandes de devis</h1>
      {requests.length === 0 ? (
        <p className="bg-background text-muted-foreground rounded-xl border p-8 text-center text-sm">
          Aucune demande reçue.
        </p>
      ) : (
        <div className="bg-background overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[48rem] text-sm">
            <thead className="bg-muted text-muted-foreground border-b text-left text-xs tracking-wide uppercase">
              <tr>
                <th className="px-4 py-3">Référence</th>
                <th className="px-4 py-3">Client</th>
                <th className="px-4 py-3">Projet</th>
                <th className="px-4 py-3">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {requests.map((r) => (
                <tr key={r.id} className="hover:bg-muted/50">
                  <td className="px-4 py-3">
                    <Link href={`/admin/demandes/${r.id}`} className="font-semibold hover:underline">
                      {r.reference}
                    </Link>
                    <p className="text-muted-foreground text-xs">{r.createdAt.toLocaleDateString("fr-FR")}</p>
                  </td>
                  <td className="px-4 py-3">
                    {r.firstName} {r.lastName}
                    <p className="text-muted-foreground text-xs">{r.email}</p>
                  </td>
                  <td className="px-4 py-3">
                    {r.technology?.name ?? "—"} · {r.material ?? "—"} · {r.quantity} ex.
                    {r.dimensions ? <p className="text-muted-foreground text-xs">{r.dimensions}</p> : null}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={REQUEST_STATUS[r.status].variant}>{REQUEST_STATUS[r.status].label}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
