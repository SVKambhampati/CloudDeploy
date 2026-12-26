"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Body = { name: string; image: string; port: number; replicas: number };

const input =
  "h-9 w-full rounded-md border border-border bg-muted/30 px-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50";

export function NewDeploymentForm({ onCreate }: { onCreate: (b: Body) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setBusy(true);
    setError(null);
    try {
      await onCreate({
        name: String(f.get("name")),
        image: String(f.get("image")),
        port: Number(f.get("port")),
        replicas: Number(f.get("replicas")),
      });
      form.reset();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold">Deploy an image</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1.4fr_5rem_5rem_auto] sm:items-end">
          <label className="space-y-1 text-xs text-muted-foreground">
            Name
            <input name="name" required pattern="[a-z0-9]([\-a-z0-9]{0,40}[a-z0-9])?" placeholder="my-api" className={input} />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            Image
            <input name="image" required placeholder="nginx:1.27-alpine" className={input} />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            Port
            <input name="port" type="number" min={1} max={65535} required defaultValue={80} className={input} />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            Replicas
            <input name="replicas" type="number" min={1} max={10} required defaultValue={2} className={input} />
          </label>
          <Button type="submit" disabled={busy} className="h-9">
            {busy ? "Deploying…" : "Deploy"}
          </Button>
        </form>
        {error && <p role="alert" className="mt-2 text-xs text-red-400">{error}</p>}
      </CardContent>
    </Card>
  );
}
