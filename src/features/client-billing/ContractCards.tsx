"use client";

import { useEffect, useState } from "react";
import { BuildingsIcon, FloppyDiskIcon } from "@phosphor-icons/react";
import { FormField } from "@/components/shared/FormField";
import { SectionCard } from "@/components/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/api-client";
import type { CompanyDetails, ProjectContract } from "./types";
import { useCompany, useSaveCompany, useSaveContract } from "./useClientBilling";

/**
 * What the client's RA bills print besides the report settings: the contract (Project → Reports) and
 * our company's own details (Settings). Client, consultant, contractor, LOA and RO come from the
 * project and its report settings.
 */

const CONTRACT_FIELDS: { key: keyof ProjectContract; label: string; type?: "number"; wide?: boolean; placeholder?: string }[] = [
  { key: "natureOfWork", label: "Nature of work", wide: true, placeholder: "INSTALLATION OF GI PIPES AND LAYING OF UNDERGROUND PE PIPE LINES" },
  { key: "workLocation", label: "Work location (covering letter)", placeholder: "RANGIA" },
  { key: "contractValueInclGst", label: "Total contract value incl. GST (MOP)", type: "number" },
  { key: "clientAddress", label: "Client address (invoice to)", wide: true },
  { key: "clientPan", label: "Client PAN" },
  { key: "clientGstin", label: "Client GSTIN" },
  { key: "invoicePrefix", label: "Invoice no. prefix", placeholder: "PBGPL/PKG/" },
  { key: "gstPercent", label: "CGST / SGST % (each)", type: "number", placeholder: "Blank: 9" },
  { key: "incomeTaxTdsPercent", label: "Income tax TDS %", type: "number", placeholder: "Blank: 1" },
  { key: "gstTdsPercent", label: "GST TDS %", type: "number", placeholder: "Blank: 2" },
  { key: "retentionPercent", label: "Retention (BOCW) %", type: "number", placeholder: "Blank: 0" },
];

const COMPANY_FIELDS: [keyof CompanyDetails, string][] = [
  ["name", "Contractor name"],
  ["pan", "PAN"],
  ["gstin", "GSTIN"],
  ["signatory", "Signatory (FOR ...)"],
  ["address", "Address"],
];

const hint = "h-9 placeholder:text-muted-foreground/45 placeholder:italic";

/** Project → Reports: the contract figures every RA bill of this project prints. */
export function ContractCard({ projectId }: { projectId: string }) {
  const [draft, setDraft] = useState<ProjectContract | null>(null);
  const [loaded, setLoaded] = useState<ProjectContract>({});
  const save = useSaveContract(projectId);
  useEffect(() => {
    let live = true;
    void apiRequest<{ contract?: ProjectContract | null }>(`/projects/${projectId}`).then((project) => {
      if (live) {
        setLoaded(project.contract ?? {});
        setDraft(null);
      }
    });
    return () => {
      live = false;
    };
  }, [projectId, save.isSuccess]);
  const shown = draft ?? loaded;
  const set = (key: keyof ProjectContract, value: string, type?: string) => setDraft({ ...shown, [key]: type === "number" ? (value === "" ? undefined : Number(value)) : value });
  return (
    <SectionCard
      title="Client billing (RA bills)"
      action={
        <Button type="button" size="sm" disabled={!draft || save.isPending} onClick={() => draft && save.mutate(draft)}>
          <FloppyDiskIcon size={14} /> {save.isPending ? "Saving..." : "Save"}
        </Button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {CONTRACT_FIELDS.map((field) => (
          <FormField key={field.key} label={field.label} className={field.wide ? "sm:col-span-2" : undefined}>
            <Input
              className={hint}
              type={field.type === "number" ? "number" : "text"}
              step="any"
              placeholder={field.placeholder}
              value={String(shown[field.key] ?? "")}
              onChange={(event) => set(field.key, event.target.value, field.type)}
            />
          </FormField>
        ))}
      </div>
    </SectionCard>
  );
}

/** Settings: our company's details, printed on every project's client bills. */
export function CompanyCard() {
  const { data: company } = useCompany();
  const save = useSaveCompany();
  const [draft, setDraft] = useState<CompanyDetails | null>(null);
  const shown = draft ?? company ?? {};
  return (
    <SectionCard
      title="Our company (on client bills)"
      action={
        <Button type="button" size="sm" disabled={!draft || save.isPending} onClick={() => draft && save.mutate(draft, { onSuccess: () => setDraft(null) })}>
          <BuildingsIcon size={14} /> {save.isPending ? "Saving..." : "Save"}
        </Button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {COMPANY_FIELDS.map(([key, label]) => (
          <FormField key={key} label={label} className={key === "address" ? "sm:col-span-2" : undefined}>
            <Input className="h-9" value={shown[key] ?? ""} onChange={(event) => setDraft({ ...shown, [key]: event.target.value })} />
          </FormField>
        ))}
      </div>
    </SectionCard>
  );
}
