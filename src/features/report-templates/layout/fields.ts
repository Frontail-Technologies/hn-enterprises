/**
 * What a report layout can print. Values are looked up by these refs
 * (`{{customer.name}}`, `field: "settings.meterMake"`...) — see resolve.ts.
 */

/** Project report settings (Project → Reports): standard values printed on every report. */
export const REPORT_SETTING_FIELDS: { key: string; label: string; placeholder?: string; group: string }[] = [
  { key: "subtitle", label: "Client sub-title", placeholder: "(A JVC of AGCL, OIL & GAIL Gas)", group: "Header" },
  { key: "roNumber", label: "RO / work order no.", placeholder: "PBGPL/GA-9.03/C&P/LMCWORKS/PKG/RO-02/24/011", group: "Header" },
  { key: "roDate", label: "RO date", placeholder: "01.06.2026", group: "Header" },
  { key: "loaNumber", label: "LOA no. (summary sheets)", placeholder: "PBGPL/GA-9.03/C&P/GI-PE_RANGIA/LOA-01", group: "Header" },
  { key: "loaDate", label: "LOA date", placeholder: "01.06.2026", group: "Header" },
  { key: "consultantShort", label: "Consultant (signature box)", placeholder: "MECON", group: "Header" },
  { key: "clientShort", label: "Client (signature box)", placeholder: "PBG", group: "Header" },
  { key: "meterMake", label: "Meter make", placeholder: "RECHEM G-1.6", group: "Meter & regulator" },
  { key: "regulatorMake", label: "Regulator make", placeholder: "GREENGLOB", group: "Meter & regulator" },
  { key: "riserTestPressure", label: "Riser testing pressure", placeholder: "3.5 KG", group: "Customer testing" },
  { key: "riserTestTime", label: "Riser testing time", placeholder: "4:00 HOURS", group: "Customer testing" },
  { key: "meterTestPressure", label: "Meter testing pressure", placeholder: "100 MBAR", group: "Customer testing" },
  { key: "meterTestTime", label: "Meter testing time", placeholder: "15 MIN", group: "Customer testing" },
  { key: "gaugeCalibrationNo", label: "Gauge calibration no. (job card)", placeholder: "BOUMMER/PG-01", group: "Customer testing" },
  { key: "gaugeCalibrationValidity", label: "Gauge calibration valid (job card)", placeholder: "15.12.2025 TO 14.12.2026", group: "Customer testing" },
  { key: "giHoldingTime", label: "GI holding time (job card)", placeholder: "4 HOURS", group: "Customer testing" },
  { key: "extraGiRate", label: "Extra GI rate incl. GST (Rs./m)", placeholder: "450.25", group: "Customer testing" },
  { key: "mdpeTestMedium", label: "MDPE testing medium", placeholder: "AIR/NITROGEN", group: "MDPE testing" },
  { key: "mdpeTestPressure", label: "MDPE testing pressure", placeholder: "6.2 kg/Cm2", group: "MDPE testing" },
  { key: "mdpeGaugeMakeNo", label: "MDPE pressure gauge make / no.", placeholder: "GL GURU/B23001004", group: "MDPE testing" },
  { key: "mdpeGaugeValidity", label: "MDPE gauge calibration validity", placeholder: "07.11.2026", group: "MDPE testing" },
  { key: "mdpeHoldingTime", label: "MDPE holding time", placeholder: "24HR", group: "MDPE testing" },
  { key: "gcPcc", label: "PCC per connection (GC report, when the customer's is blank)", placeholder: "10", group: "GC report" },
];

/** Sizes printed on MDPE reports, with the LMC pipe size they total. */
export const MDPE_SIZES = [
  { key: "125", label: "125MM", pipeSize: "125 mm" },
  { key: "90", label: "90MM", pipeSize: "90 mm" },
  { key: "63", label: "63MM", pipeSize: "63 mm" },
  { key: "32", label: "32MM", pipeSize: "32 mm" },
  { key: "20", label: "20MM", pipeSize: "20 mm" },
] as const;

/** Section and source of the main customer fields, shown when an admin edits printed labels. */
export const FIELD_INFO: Record<string, { section: string; source: string }> = {
  "project.client": { section: "Header", source: "Project → Client" },
  "project.consultant": { section: "Header", source: "Project → Consultant" },
  "project.contractor": { section: "Header", source: "Project → Contractor" },
  "customer.name": { section: "Customer", source: "Customer name" },
  "customer.bpNo": { section: "Customer", source: "BP / TR number" },
  "customer.mobile": { section: "Customer", source: "Mobile number" },
  "customer.address": { section: "Customer", source: "Full address" },
  "customer.area": { section: "Customer", source: "City / area" },
  "customer.connectionType": { section: "Customer", source: "Connection type" },
  "customer.reportNoGi": { section: "Customer", source: "GI report number" },
  "customer.reportNoConversion": { section: "Customer", source: "Conversion report number" },
  "customer.meterNo": { section: "Meter", source: "Meter & Commissioning → Meter no." },
  "customer.meterType": { section: "Meter", source: "Meter & Commissioning → Meter type" },
  "customer.meterReading": { section: "Meter", source: "Meter & Commissioning → Meter reading" },
  "customer.regulatorNo": { section: "Meter", source: "Meter & Commissioning → Regulator no." },
  "customer.regulatorPressure": { section: "Meter", source: "Meter & Commissioning → Regulator pressure" },
  "dates.installation": { section: "Dates", source: "Meter & Commissioning → Installation date" },
  "dates.commissioning": { section: "Dates", source: "Meter & Commissioning → Commissioning date" },
  "dates.conversion": { section: "Dates", source: "Meter & Commissioning → Conversion date" },
  "settings.meterMake": { section: "Settings", source: "Project → Reports → Meter make" },
  "settings.regulatorMake": { section: "Settings", source: "Project → Reports → Regulator make" },
  "settings.riserTestPressure": { section: "Settings", source: "Project → Reports → Riser testing pressure" },
  "settings.riserTestTime": { section: "Settings", source: "Project → Reports → Riser testing time" },
  "settings.meterTestPressure": { section: "Settings", source: "Project → Reports → Meter testing pressure" },
  "settings.meterTestTime": { section: "Settings", source: "Project → Reports → Meter testing time" },
};
