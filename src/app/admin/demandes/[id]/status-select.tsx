"use client";

import { useState, useTransition } from "react";
import type { QuoteRequestStatus } from "@/generated/prisma/enums";
import { Alert } from "@/components/ui/card";
import { updateQuoteRequestStatus } from "@/features/admin/actions";
import { REQUEST_STATUS } from "../status";

export function RequestStatusSelect({ id, status }: { id: string; status: QuoteRequestStatus }) {
  const [value, setValue] = useState(status);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-2">
      <label htmlFor="request-status" className="text-sm font-medium">
        Statut de la demande
      </label>
      <select
        id="request-status"
        value={value}
        disabled={pending}
        className="bg-background h-11 w-full max-w-xs rounded-lg border px-3 text-sm"
        onChange={(e) => {
          const next = e.target.value as QuoteRequestStatus;
          const prev = value;
          setValue(next);
          start(async () => {
            const res = await updateQuoteRequestStatus({ id, status: next });
            if (!res.ok) {
              setValue(prev);
              setError(res.message);
            } else setError(null);
          });
        }}
      >
        {Object.entries(REQUEST_STATUS).map(([k, v]) => (
          <option key={k} value={k}>
            {v.label}
          </option>
        ))}
      </select>
      {error ? <Alert tone="error">{error}</Alert> : null}
    </div>
  );
}
