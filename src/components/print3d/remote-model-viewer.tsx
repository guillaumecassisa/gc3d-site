"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { loadModelFile, type LoadedModel } from "./load-model";

const ModelViewer = dynamic(() => import("./model-viewer").then((m) => m.ModelViewer), { ssr: false });

/** Aperçu 3D d'un fichier privé, chargé via la route autorisée /api/files/[id]. */
export function RemoteModelViewer({ fileId, name }: { fileId: string; name: string }) {
  const [model, setModel] = useState<LoadedModel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reset, setReset] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/files/${fileId}`, { cache: "no-store" });
        if (!res.ok) throw new Error();
        const blob = await res.blob();
        const loaded = await loadModelFile(new File([blob], name));
        if (!cancelled) setModel(loaded);
      } catch {
        if (!cancelled) setError("Aperçu indisponible pour ce fichier.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fileId, name]);

  return (
    <div className="bg-muted relative h-[26rem] overflow-hidden rounded-xl border">
      {model ? (
        <>
          <ModelViewer geometry={model.geometry} resetSignal={reset} />
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="absolute top-3 right-3"
            onClick={() => setReset((n) => n + 1)}
          >
            <RotateCcw aria-hidden />
            Recentrer
          </Button>
        </>
      ) : (
        <p className="text-muted-foreground grid h-full place-items-center text-sm">
          {error ?? "Chargement du modèle…"}
        </p>
      )}
    </div>
  );
}
