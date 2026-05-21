"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CreateDeploymentInput } from "@/lib/api";

interface Props {
  open: boolean;
  onClose: () => void;
  onCreate: (input: CreateDeploymentInput) => Promise<void>;
}

const K8S_NAME_RE = /^[a-z0-9][a-z0-9-]*[a-z0-9]$|^[a-z0-9]$/;

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between">
        <label className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-white/40">
          {label}
        </label>
        {hint && <span className="font-sans text-[11px] text-white/25">{hint}</span>}
      </div>
      {children}
      {error && <p className="font-sans text-[11px] text-[#ff453a]">{error}</p>}
    </div>
  );
}

const inputClass =
  "w-full rounded-md border border-white/[0.08] bg-white/[0.03] px-3 py-2 font-mono text-[13px] text-foreground placeholder:text-white/20 outline-none transition-all duration-150 focus:border-white/[0.2] focus:bg-white/[0.05]";

export function NewDeploymentModal({ open, onClose, onCreate }: Props) {
  const [name, setName]           = useState("");
  const [image, setImage]         = useState("");
  const [port, setPort]           = useState("80");
  const [replicas, setReplicas]   = useState("1");
  const [namespace, setNamespace] = useState("default");
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors]       = useState<Record<string, string>>({});

  function validate() {
    const e: Record<string, string> = {};
    if (!name) e.name = "Required";
    else if (!K8S_NAME_RE.test(name)) e.name = "Lowercase letters, numbers, hyphens only";
    else if (name.length > 63) e.name = "Max 63 characters";
    if (!image) e.image = "Required";
    const p = Number(port);
    if (!port || isNaN(p) || p < 1 || p > 65535) e.port = "Valid port 1–65535";
    const r = Number(replicas);
    if (!replicas || isNaN(r) || r < 1 || r > 20) e.replicas = "1–20";
    if (!namespace) e.namespace = "Required";
    return e;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setErrors({});
    setSubmitting(true);
    try {
      await onCreate({ name, image, port: Number(port), replicas: Number(replicas), namespace });
      handleClose();
    } catch (err: any) {
      setErrors({ _form: err.message ?? "Deployment failed" });
    } finally {
      setSubmitting(false);
    }
  }

  function handleClose() {
    if (submitting) return;
    setName(""); setImage(""); setPort("80"); setReplicas("1"); setNamespace("default");
    setErrors({});
    onClose();
  }

  return (
    <Dialog.Root open={open} onOpenChange={(v) => !v && handleClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm animate-fade-in" />
        <Dialog.Content
          className="fixed left-1/2 top-1/2 z-50 w-[480px] max-w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 border border-white/[0.08] bg-[#0d0d0d] shadow-lg animate-fade-in-up outline-none"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/[0.06] px-6 py-5">
            <div>
              <Dialog.Title className="font-sans text-[15px] font-semibold text-foreground">
                New Deployment
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 font-sans text-[12px] text-white/35">
                Deploy a container to the Kubernetes cluster.
              </Dialog.Description>
            </div>
            <button
              onClick={handleClose}
              className="flex h-7 w-7 items-center justify-center rounded-md text-white/35 transition-all hover:bg-white/[0.06] hover:text-white/70"
            >
              <X className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-5 px-6 py-6">
            <Field label="Name" hint="e.g. my-api" error={errors.name}>
              <input
                className={cn(inputClass, errors.name && "border-[#ff453a]/40")}
                placeholder="api-gateway"
                value={name}
                onChange={(e) => setName(e.target.value.toLowerCase())}
                autoComplete="off"
                spellCheck={false}
              />
            </Field>

            <Field label="Image" hint="Docker image" error={errors.image}>
              <input
                className={cn(inputClass, errors.image && "border-[#ff453a]/40")}
                placeholder="nginx:1.25-alpine"
                value={image}
                onChange={(e) => setImage(e.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Port" error={errors.port}>
                <input
                  className={cn(inputClass, errors.port && "border-[#ff453a]/40")}
                  type="number"
                  placeholder="80"
                  min={1}
                  max={65535}
                  value={port}
                  onChange={(e) => setPort(e.target.value)}
                />
              </Field>
              <Field label="Replicas" error={errors.replicas}>
                <input
                  className={cn(inputClass, errors.replicas && "border-[#ff453a]/40")}
                  type="number"
                  placeholder="1"
                  min={1}
                  max={20}
                  value={replicas}
                  onChange={(e) => setReplicas(e.target.value)}
                />
              </Field>
            </div>

            <Field label="Namespace" error={errors.namespace}>
              <input
                className={cn(inputClass, errors.namespace && "border-[#ff453a]/40")}
                placeholder="default"
                value={namespace}
                onChange={(e) => setNamespace(e.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
            </Field>

            {errors._form && (
              <p className="rounded-md border border-[#ff453a]/20 bg-[#ff453a]/[0.06] px-4 py-3 font-sans text-[12px] text-[#ff453a]">
                {errors._form}
              </p>
            )}

            {/* Footer */}
            <div className="flex items-center justify-end gap-2 border-t border-white/[0.06] pt-5">
              <Button type="button" variant="ghost" size="sm" onClick={handleClose} disabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Deploying...
                  </>
                ) : (
                  "Deploy"
                )}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
