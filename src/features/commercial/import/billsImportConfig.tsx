"use client";

import { useMemo } from "react";
import type { ImportPreviewColumn, ImportRowDraft, ImportWorkspaceConfig, RowEditorProps } from "@/components/shared/import-workspace";
import { DatePicker } from "@/components/shared/DatePicker";
import { FormField } from "@/components/shared/FormField";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useActiveMasterValuesQuery } from "@/features/management/hooks/useMasters";
import { masterValuesApi } from "@/features/management/services/masters.service";
import { useProjectsQuery } from "@/features/projects/hooks/useProjects";
import { projectsApi } from "@/features/projects/services/projects.service";
import { exportColumnTemplate, type TemplateColumn } from "@/lib/export-excel";
import { billsImportApi, type BillImportRow, type BillImportRowData, type BillImportType } from "../services/bills-import.service";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}/;

async function downloadBillsTemplate(billType: BillImportType) {
  const [projects, modes] = await Promise.all([projectsApi.list().catch(() => []), masterValuesApi.activeValues("Payment Types").catch(() => [])]);
  const columns: TemplateColumn[] = [
    { label: "Bill No", required: true, note: "Unique in this list." },
    { label: "Project", required: true, options: projects.map((project) => project.name) },
    { label: "Bill Date", type: "date" },
    { label: "Due Date", type: "date" },
    { label: "Amount", required: true, type: "number", note: "Excluding GST." },
    { label: "Tax", type: "number", note: "GST amount." },
    { label: "TDS", type: "number", note: "Income tax TDS deducted." },
    { label: billType === "hn" ? "Royalty" : "TDS (GST)", type: "number" },
    { label: "PRS", type: "number" },
    { label: "Bank Guarantee", type: "number" },
    { label: "Hold Amount", type: "number" },
    { label: "Status", options: ["Submitted", "Draft"], note: "Blank: Submitted." },
    { label: "Remarks" },
    { label: "Received", type: "number", note: "Already received: entered as a payment." },
    { label: "Received Date", type: "date", note: "Blank: the bill date." },
    { label: "Mode", options: modes, strict: false, note: "Blank: Bank Transfer." },
  ];
  await exportColumnTemplate(billType === "hn" ? "hn_bills_template.xlsx" : "bills_template.xlsx", columns);
}

function toDraft(row: BillImportRow): ImportRowDraft<BillImportRowData> {
  const { rowNumber, error, ...data } = row;
  return { tempId: String(rowNumber), rowNumber, data, status: error ? "invalid" : "valid", errors: error ? [{ message: error }] : [], warnings: [], isEdited: false, isRemoved: false };
}

const PREVIEW_COLUMNS: ImportPreviewColumn<BillImportRowData>[] = [
  { key: "billNumber", label: "Bill no", width: 160, getValue: (row) => row.data.billNumber },
  { key: "project", label: "Project", width: 220, getValue: (row) => row.data.project },
  { key: "billDate", label: "Bill date", width: 110, getValue: (row) => row.data.billDate },
  { key: "amount", label: "Amount", width: 110, getValue: (row) => row.data.amount },
  { key: "tax", label: "Tax", width: 100, getValue: (row) => row.data.tax },
  { key: "received", label: "Received", width: 110, getValue: (row) => row.data.received },
];

function BillImportRowEditor({ data, onChange, errors, billType }: RowEditorProps<BillImportRowData> & { billType: BillImportType }) {
  const { data: projects = [] } = useProjectsQuery();
  const { data: modes = [] } = useActiveMasterValuesQuery("Payment Types");
  const set = (key: keyof BillImportRowData, value: string) => onChange({ ...data, [key]: value });
  const number = (key: keyof BillImportRowData, label: string, required = false) => (
    <FormField label={label} required={required}>
      <Input inputMode="decimal" value={data[key]} onChange={(event) => set(key, event.target.value)} />
    </FormField>
  );
  const date = (key: keyof BillImportRowData, label: string) => (
    <FormField label={label}>
      <DatePicker value={ISO_DATE.test(data[key]) ? data[key] : undefined} onChange={(value) => set(key, value)} />
    </FormField>
  );
  return (
    <div className="space-y-3">
      {errors.length ? (
        <ul className="list-inside list-disc rounded-lg border border-destructive/30 bg-destructive/5 p-2 text-xs text-destructive">
          {errors.map((error, index) => (
            <li key={index}>{error.message}</li>
          ))}
        </ul>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Bill no" required>
          <Input value={data.billNumber} onChange={(event) => set("billNumber", event.target.value)} />
        </FormField>
        <FormField label="Project" required>
          <SearchableSelect
            value={projects.find((project) => project.name === data.project)?.id ?? undefined}
            onValueChange={(id) => set("project", projects.find((project) => project.id === id)?.name ?? "")}
            placeholder={data.project || "Select project"}
            options={projects.map((project) => ({ value: project.id, label: project.name }))}
            className="w-full"
          />
        </FormField>
        {date("billDate", "Bill date")}
        {date("dueDate", "Due date")}
        {number("amount", "Amount (excl. GST)", true)}
        {number("tax", "Tax")}
        {number("tdsIncome", "TDS")}
        {number("tdsGst", billType === "hn" ? "Royalty" : "TDS (GST)")}
        {number("prs", "PRS")}
        {number("bankGuarantee", "Bank guarantee")}
        {number("holdAmount", "Hold amount")}
        <FormField label="Status">
          <Select value={data.status || "Submitted"} onValueChange={(value) => set("status", String(value ?? ""))}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Submitted">Submitted</SelectItem>
              <SelectItem value="Draft">Draft</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        {number("received", "Received")}
        {date("receivedDate", "Received date")}
        <FormField label="Mode">
          <Select value={data.mode || undefined} onValueChange={(value) => set("mode", String(value ?? ""))}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Bank Transfer" />
            </SelectTrigger>
            <SelectContent>
              {modes.map((mode) => (
                <SelectItem key={mode.id} value={mode.value}>
                  {mode.value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      </div>
      <FormField label="Remarks">
        <Textarea value={data.remarks} onChange={(event) => set("remarks", event.target.value)} rows={2} />
      </FormField>
    </div>
  );
}

export function useBillsImportConfig(billType: BillImportType): ImportWorkspaceConfig<BillImportRowData> {
  return useMemo<ImportWorkspaceConfig<BillImportRowData>>(
    () => ({
      module: billType === "hn" ? "hn-bills" : "bills",
      title: billType === "hn" ? "Import HN bills" : "Import bills",
      description: "Upload an Excel file to add many bills at once (one row per bill, its project by name). A Received amount is entered as a payment. Rows with problems can be fixed here.",
      entityLabelPlural: "Bills",
      onDownloadTemplate: () => void downloadBillsTemplate(billType),
      columns: PREVIEW_COLUMNS,
      renderEditor: (props) => <BillImportRowEditor {...props} billType={billType} />,
      async preview(file) {
        const result = await billsImportApi.preview(file, billType);
        return { rows: [...result.validRows, ...result.invalidRows].sort((a, b) => a.rowNumber - b.rowNumber).map(toDraft) };
      },
      async validateRow(row) {
        const { error } = await billsImportApi.validateRow(row.data, billType);
        return { data: row.data, status: error ? "invalid" : "valid", errors: error ? [{ message: error }] : [], warnings: [] };
      },
      async commit(rows) {
        const result = await billsImportApi.confirm(rows.map((row) => ({ rowNumber: row.rowNumber, ...row.data })), billType);
        return { imported: result.imported, failed: result.failed };
      },
    }),
    [billType],
  );
}
