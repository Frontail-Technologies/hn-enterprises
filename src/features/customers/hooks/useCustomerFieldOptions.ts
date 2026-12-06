import { useMemo } from "react";
import { useActiveMasterValuesQuery } from "@/features/management/hooks/useMasters";
import type { FieldDefinition } from "../config/customer-fields";
import { paymentStatusOptions, yesNoOptions } from "../config/customer-options";
import type {
  BillingCompletionStatus,
  CommissioningConversionDetails,
  CustomerConnectionDetails,
} from "../types/customer.types";

/**
 * The one hook that resolves runtime master-data options (connection types,
 * house types, schemes, meter types, document categories) for use alongside
 * the static field shape in `config/customer-fields.ts` and `config/lmc-fields.ts`.
 * Consolidates what used to be three separate `useActiveMasterValuesQuery`-calling
 * hooks (`useCustomerConnectionFields`, `useCommissioningConversionFields`,
 * `useCustomerDocumentCategories`) into a single call site.
 */
/** Conversion checklist answers (printed on the conversion report). */
const CHECK_ANSWERS = ["Yes", "No", "NA"] as const;

export function useCustomerFieldOptions() {
  const { data: connectionTypes = [] } = useActiveMasterValuesQuery("Connection Types");
  const { data: houseTypes = [] } = useActiveMasterValuesQuery("House Types");
  const { data: schemes = [] } = useActiveMasterValuesQuery("Schemes");
  const { data: meterTypes = [] } = useActiveMasterValuesQuery("Meter Types");
  const { data: regulatorPressures = [] } = useActiveMasterValuesQuery("Regulator Pressures");
  const { data: documentCategoryValues = [] } = useActiveMasterValuesQuery("Document Categories");
  const { data: paymentModes = [] } = useActiveMasterValuesQuery("Payment Types");

  const customerConnectionFields = useMemo<FieldDefinition<CustomerConnectionDetails>[]>(
    () => [
      { key: "customerName", label: "Customer Name" },
      { key: "mobileNo", label: "Mobile Number" },
      { key: "trBpNo", label: "BP / TR Number" },
      { key: "fullAddress", label: "Address", input: "textarea" },
      {
        key: "connectionType",
        label: "Connection Type",
        input: "select",
        options: connectionTypes.map((t) => t.value),
      },
      {
        key: "houseType",
        label: "House Type",
        input: "select",
        options: houseTypes.map((t) => t.value),
      },
      {
        key: "scheme",
        label: "Scheme",
        input: "select",
        options: schemes.map((t) => t.value),
      },
      {
        key: "jobCardDone",
        label: "Job Card Done",
        input: "select",
        options: yesNoOptions,
      },
      { key: "reportNoGi", label: "GI Report Number" },
      { key: "reportNoGc", label: "GC Report Number" },
      { key: "reportNoConversion", label: "Conversion Report Number" },
    ],
    [connectionTypes, houseTypes, schemes],
  );

  const commissioningConversionFields = useMemo<FieldDefinition<CommissioningConversionDetails>[]>(
    () => [
      { key: "meterNo", label: "Meter No." },
      { key: "installationDate", label: "Installation Date", input: "date" },
      { key: "commissioningDate", label: "Commissioning Date", input: "date" },
      { key: "conversionDate", label: "Conversion Date", input: "date" },
      {
        key: "regulatorPressure",
        label: "Regulator Pressure",
        input: "select",
        options: regulatorPressures.map((p) => p.value),
      },
      { key: "regulatorNo", label: "Regulator No." },
      {
        key: "meterType",
        label: "Meter Type",
        input: "select",
        options: meterTypes.map((t) => t.value),
      },
      { key: "meterReading", label: "Meter Reading", input: "meter", digits: 8 },
      {
        key: "nonConversionRemark",
        label: "Non-Conversion Remark",
        input: "textarea",
      },
      { key: "rfcVisitDate", label: "RFC Visit Date", input: "date" },
      { key: "checkLeakTest", label: "Leak test with soap solution - no leakage", input: "select", options: CHECK_ANSWERS },
      { key: "checkMeterFixed", label: "Meter & regulator fixed, isolation valve working", input: "select", options: CHECK_ANSWERS },
      { key: "checkApplianceHose", label: "Appliance valve, rubber hose & clamps fitted", input: "select", options: CHECK_ANSWERS },
      { key: "checkFlame", label: "Burner flame blue and steady", input: "select", options: CHECK_ANSWERS },
      { key: "checkBriefed", label: "Customer briefed on safe use of PNG", input: "select", options: CHECK_ANSWERS },
      { key: "checkEmergencyNo", label: "Emergency contact sticker given", input: "select", options: CHECK_ANSWERS },
      { key: "checkWarningPlate", label: "Warning plate fixed", input: "select", options: CHECK_ANSWERS },
    ],
    [meterTypes, regulatorPressures],
  );

  const documentCategories = useMemo(
    () => documentCategoryValues.map((c) => c.value),
    [documentCategoryValues],
  );

  // Payment Mode uses the same canonical "Payment Types" master values as
  // the commercial Payment dialogs/import - it was previously rendered as
  // free text here, out of step with those.
  const billingCompletionFields = useMemo<FieldDefinition<BillingCompletionStatus>[]>(
    () => [
      { key: "paymentStatus", label: "Payment Status", input: "select", options: paymentStatusOptions },
      { key: "paymentMode", label: "Payment Mode", input: "select", options: paymentModes.map((m) => m.value) },
      { key: "initialAmount", label: "Initial Amount", input: "number" },
      { key: "jmrDone", label: "JMR Done", input: "boolean" },
      { key: "jmrSubmittedInPbg", label: "JMR Submitted in PBG", input: "boolean" },
      { key: "giBillDone", label: "GI Bill Done", input: "boolean" },
      { key: "gcBillDone", label: "GC Bill Done", input: "boolean" },
      { key: "conversionBillDone", label: "Conversion Bill Done", input: "boolean" },
      { key: "remark", label: "Remark", input: "textarea" },
    ],
    [paymentModes],
  );

  return {
    customerConnectionFields,
    commissioningConversionFields,
    billingCompletionFields,
    documentCategories,
  };
}
