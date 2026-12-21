import type { LayoutBlock, LayoutCell, LayoutRow, ReportTemplateLayoutDefinition } from "./types";

/**
 * The built-in report set, laid out like Purba Bharati Gas / MECON's paper forms
 * (references/reports). Plain data: a project can pick another template per report
 * kind, and copies can be edited once a template builder exists.
 */

type CellExtra = Omit<LayoutCell, "w" | "text" | "field">;
const t = (w: number, text: string, extra: CellExtra = {}): LayoutCell => ({ w, text, ...extra });
const f = (w: number, field: string, extra: CellExtra = {}): LayoutCell => ({ w, field, ...extra });
const b = (w: number, text: string, extra: CellExtra = {}): LayoutCell => t(w, text, { bold: true, ...extra });
const row = (cells: LayoutCell[], h?: number): LayoutRow => ({ cells, h });
const grid = (...rows: LayoutRow[]): LayoutBlock => ({ type: "grid", rows });

/** MECON logo | title lines | client logo (most PBG forms). */
const logoHeader = (middle: LayoutCell, h = 46): LayoutBlock =>
  grid(row([{ w: 16, image: "consultantLogo" }, middle, { w: 16, image: "clientLogo" }], h));

/**
 * What Purba Bharati Gas / MECON's forms print when the project hasn't set its own
 * (Project → Reports overrides every one).
 */
export const PBG_DEFAULTS: Record<string, string> = {
  "project.client": "PURBA BHARATI GAS PVT.LTD.",
  "project.consultant": "MECON LIMITED",
  "settings.subtitle": "(A JVC of AGCL, OIL & GAIL Gas)",
  "settings.consultantShort": "MECON",
  "settings.clientShort": "PBGPL",
  "settings.meterMake": "RECHEM -G.1.6",
  "settings.regulatorMake": "GREENGLOB",
  "settings.riserTestPressure": "3.5KG",
  "settings.riserTestTime": "4:00 HOURS",
  "settings.meterTestPressure": "100MBAR",
  "settings.meterTestTime": "15MIN",
  "settings.extraGiRate": "450.25",
  "settings.mdpeTestMedium": "AIR/NITROGEN",
  "settings.mdpeTestPressure": "6.2 kg/Cm2",
  "settings.mdpeHoldingTime": "24HR",
  "settings.giHoldingTime": "4 HOURS",
};
const PBG_IMAGES = { consultantLogo: "/report-logos/mecon.png", clientLogo: "/report-logos/pbgpl.png" } as const;

const PARTIES = ["{{project.contractor}}", "{{settings.consultantShort}}", "{{settings.clientShort}}"];

// ---------------------------------------------------------------- Job Card (customer)
/*
 * Laid out cell for cell like the client's Excel job card (references/sap.xlsx): columns A-M at
 * Excel's widths, merged cells as stacked cells, row heights scaled to fill A4.
 */
const XL_COLS: Record<string, number> = { A: 9.14, B: 9.86, C: 9.14, D: 9.14, E: 9.14, F: 13.57, G: 13.86, H: 9.14, I: 9.57, J: 11.57, K: 9.14, L: 6, M: 19 };
const XL_LETTERS = Object.keys(XL_COLS);
/** Width of Excel columns "C:H" (or "D"). */
const xlW = (range: string) => {
  const [from, to = from] = range.split(":");
  return XL_LETTERS.slice(XL_LETTERS.indexOf(from), XL_LETTERS.indexOf(to) + 1).reduce((acc, letter) => acc + XL_COLS[letter], 0);
};
/** Cell builders for columns `range` inside a parent span (widths are % of the parent). */
const xl = (parent: string) => {
  const pct = (range: string) => (xlW(range) / xlW(parent)) * 100;
  return {
    t: (range: string, text: string, extra: CellExtra = {}) => t(pct(range), text, extra),
    b: (range: string, text: string, extra: CellExtra = {}) => b(pct(range), text, extra),
    f: (range: string, field: string, extra: CellExtra = {}) => f(pct(range), field, { hand: true, align: "center", ...extra }),
    stack: (range: string, rows: LayoutRow[]): LayoutCell => ({ w: pct(range), stack: rows }),
    image: (range: string, image: LayoutCell["image"]): LayoutCell => ({ w: pct(range), image }),
  };
};
const JC_ROW = 10.4;

/** Material details (left), as the client's card: S.No / description / size / unit / quantity. */
const jcMaterials = (() => {
  const p = xl("A:F");
  const d = xl("D:F");
  const c = xl("C:F");
  const head = (range: string, text: string) => p.b(range, text, { size: 5.8, align: "center" });
  const serials = (from: number) => p.stack("A", [0, 1, 2].map((n) => row([t(100, String(from + n))])));
  const sized = (items: [string, string, string][]) => p.stack("D:F", items.map(([size, unit, field]) => row([d.b("D", size), d.b("E", unit), d.f("F", field)])));
  const single = (no: string, label: string, size: string, unit: string, field: string) =>
    row([p.t("A", no), p.b("B:C", label), p.b("D", size), p.b("E", unit), p.f("F", field)]);
  return [
    row([head("A", "S.NO."), head("B:C", "DESCRIPTION"), head("D", "SIZE"), head("E", "UNIT"), head("F", "QUANTITY")]),
    single("1", "TF TO REG GI PIPE", '1/2"', "MTR", "gi.tfToRegulator"),
    // The inlet (up to the meter) is often 3/4" (drawing materials count every size).
    single("2", "INLET GI PIPE", '1/2" / 3/4"', "MTR", "gi.lateral"),
    single("3", "OUTLET GI PIPE", '1/2"', "MTR", "gi.outlet"),
    row([serials(4), p.b("B:C", "TOTAL GI PIPE"), sized([['1/2"', "MTR", "gi.half"], ['3/4"', "MTR", "gi.threeQuarter"], ['1"', "MTR", "gi.one"]])]),
    row([serials(7), p.b("B:C", "ISOLATION VALVE"), sized([['1/2"', "NOS", "valves.half"], ['3/4"', "NOS", "valves.threeQuarter"], ['1"', "NOS", "valves.one"]])]),
    single("10", "APPLIANCE VALVE", '1/2"', "NOS", "valves.appliance"),
    row([
      serials(11),
      p.b("B", "REGULATOR", { size: 5.6 }),
      p.stack(
        "C:F",
        [
          ["6BAR-100MBAR", "valves.regulator6to100"],
          ["6BAR-21MBAR", "valves.regulator6to21"],
          ["100MBAR-21MBAR", "valves.regulator100to21"],
        ].map(([type, field]) => row([c.b("C:D", type), c.b("E", "NOS"), c.f("F", field)])),
      ),
    ]),
    single("14", "WARNING PLATE", "3MM", "NOS", "valves.warningPlate"),
  ];
})();

/** Testing details under the materials (left), as the client's card (references/sap.xlsx A57:F64). */
const jcTesting = (() => {
  const p = xl("A:F");
  const reading = (no: string, a: number, b: number) =>
    row([p.t("A", no), p.f("B:C", `gi.test${a}Time`), p.f("D", `gi.test${a}Pressure`), p.f("E", `gi.test${b}Time`), p.f("F", `gi.test${b}Pressure`)]);
  return [
    row([p.b("A:F", "TESTING DETAILS", { align: "center", size: 7 })]),
    row([p.b("A:C", "GAUGE CALIBRATION NO", { align: "center" }), p.f("D:F", "settings.gaugeCalibrationNo", { hand: false, bold: true })]),
    row([p.b("A:C", "GAUGE CALIBRATION DATE UP TO", { align: "center", size: 5.6 }), p.f("D:F", "settings.gaugeCalibrationValidity", { hand: false, bold: true })]),
    reading("1", 1, 2),
    reading("2", 3, 4),
    row(
      [
        p.b(
          "A:F",
          "REMARK-: I HERE BY CONFIRM THAT METER INSTALLATION AND ROUTING OF GI AND COPPER PIPES WERE CARRIED OUT BY {{settings.clientShort}} IN MY HOUSE HAS BEEN DONE TO THE BEST OF MY SATISFACTION.",
          { valign: "top", size: 5.8 },
        ),
      ],
      JC_ROW * 3,
    ),
  ];
})();

/** Fittings by size (middle, sap.xlsx G42:I64): elbow, equal tee, socket, plug, clamp, height clamp, meter adapter set, union. */
const jcFittings = (() => {
  const p = xl("G:I");
  const hi = xl("H:I");
  const group = (label: string, sizes: [string, string][]) =>
    row([p.b("G", label, { align: "center" }), p.stack("H:I", sizes.map(([size, field]) => row([hi.b("H", size), hi.f("I", field)])))]);
  const three = (label: string, key: string) => group(label, [['1/2"', `fit.${key}HalfInch`], ['3/4"', `fit.${key}ThreeQuarterInch`], ['1"', `fit.${key}OneInch`]]);
  return [
    row([p.b("G", "DESCRIPTION", { size: 5.8 }), p.b("H", "SIZE", { size: 5.8 }), p.b("I", "QUANTITY", { size: 5.8 })]),
    group("ELBOW", [['1/2"', "fit.elbowHalfAll"], ['3/4"', "fit.elbowThreeQuarterAll"], ['1"', "fit.elbowOneInch"]]),
    three("EQUAL TEE", "tee"),
    three("SOCKET", "socket"),
    three("PLUG", "plug"),
    three("CLAMP", "clamp"),
    group("HEIGHT CLAMP", [['1/2"x3"', "fit.clamp3InchToHalfInch"], ['1/2"x4"', "fit.heightClampHalfBy4Inch"], ['1/2"x6"', "fit.heightClampHalfBy6Inch"]]),
    row([p.b("G", "METER ADAPTER SET", { size: 5.6 }), p.b("H", '3/4"x1/2"'), p.f("I", "fit.meterAdapterSet")]),
    three("UNION", "union"),
  ];
})();

/**
 * Nipples and reducing fittings (right, sap.xlsx J42:M64), then the customer's other fittings
 * (`fitlist.N.name / qty`) in the rows the card leaves blank.
 */
export const JC_OTHER_SLOTS = 3;
const jcNipples = (() => {
  const p = xl("J:M");
  const km = xl("K:M");
  const lm = xl("L:M");
  const bySize = (size: string, lengths: [string, string][]) => row([km.b("K", size), km.stack("L:M", lengths.map(([length, field]) => row([lm.b("L", length), lm.f("M", field)])))]);
  const reducing = (label: string, size: string, others: [string, string][]) =>
    row([p.b("J", label, { align: "center" }), p.b("K", size), p.stack("L:M", [...others, ["", ""]].map(([other, field]) => row([lm.b("L", other), field ? lm.f("M", field) : lm.t("M", "")])))]);
  return [
    row([p.b("J", "DESCRIPTION", { size: 5.8 }), p.b("K:L", "SIZE", { size: 5.8 }), p.b("M", "QUANTITY", { size: 5.8 })]),
    row([
      p.b("J", "PIPE NIPPLE", { align: "center" }),
      p.stack("K:M", [
        bySize('1/2"', [['2"', "fit.nipple2Inch"], ['3"', "fit.nipple3Inch"], ['4"', "fit.nipple4Inch"]]),
        bySize('3/4"', [['2"', "fit.nippleThreeQuarterBy2Inch"], ['3"', "fit.nippleThreeQuarterBy3Inch"], ['4"', "fit.nippleThreeQuarterBy4Inch"]]),
        bySize('1"', [['2"', "fit.nippleOneBy2Inch"], ['3"', "fit.nippleOneBy3Inch"], ['4"', "fit.nippleOneBy4Inch"]]),
      ]),
    ]),
    reducing("R ELBOW", '1/2"', [['1"', "fit.reducerElbowOneToHalfInch"], ['3/4"', "fit.reducerElbowThreeQuarterToHalfInch"]]),
    reducing("R TEE", '3/4"', [['1"', "fit.reducerTeeThreeQuarterToOneInch"], ['1/2"', "fit.reducerTeeThreeQuarterToHalfInch"]]),
    reducing("R SOCKET", '1"', [['3/4"', "fit.reducerSocketOneToThreeQuarterInch"], ['1/2"', "fit.reducerSocketOneToHalfInch"]]),
    row([p.b("J:L", "METER CLAMP"), p.f("M", "fit.meterClamp")]),
    ...Array.from({ length: JC_OTHER_SLOTS }, (_, index) =>
      row([p.f("J:L", `fitlist.${index + 1}.name`, { hand: false, bold: true, align: "left", size: 5.6 }), p.f("M", `fitlist.${index + 1}.qty`)]),
    ),
  ];
})();

const jobCard: ReportTemplateLayoutDefinition = {
  id: "png-connection-job-card",
  kind: "job_card",
  level: "customer",
  title: "PNG Connection Job Card",
  category: "Job Card",
  description: "Connection job card as the client's card (sap.xlsx): customer, dates, isometric, material details in three column groups (GI pipe and valves with the testing details under them, fittings by size, nipples and reducing fittings), and signatures.",
  layout: {
    defaults: PBG_DEFAULTS,
    defaultImages: PBG_IMAGES,
    pages: [
      {
        fontSize: 6.3,
        rowH: JC_ROW,
        cellPad: 1.6,
        blocks: [
          (() => {
            const all = xl("A:M");
            const head = xl("C:K");
            const left = xl("A:H");
            const right = xl("I:M");
            const date = (label: string, field: string) => row([right.b("I:J", label), right.f("K:M", field)]);
            return grid(
              row(
                [
                  all.image("A:B", "consultantLogo"),
                  all.stack("C:K", [
                    row([head.b("C:K", "CLIENT                    : {{project.client}}", { size: 9.5 })], 13.5),
                    row([head.b("C:K", "CONSULTANT      : {{project.consultant}}", { size: 9.5 })], 13.5),
                    row([head.b("C:H", "PNG CONNECTION JOB CARD", { size: 9.5 }), head.b("I", "REPORT NO"), head.f("J:K", "customer.reportNoGi", { hand: false, bold: true })], 21),
                  ]),
                  all.image("L:M", "clientLogo"),
                ],
                48,
              ),
              row([
                all.stack("A:H", [
                  row([left.b("A:B", "BP NO-:"), left.f("C:H", "customer.bpNo", { align: "left" })]),
                  row([left.b("A:B", "CUSTOMER NAME-:"), left.f("C:H", "customer.name", { align: "left" })]),
                  row([left.b("A:B", "ADDRESS-:", { valign: "top" }), left.f("C:H", "customer.address", { align: "left", valign: "top" })], JC_ROW * 3),
                  row([left.b("A:B", "CONTRACTOR-:"), left.f("C:H", "project.contractor", { hand: false, bold: true, align: "left" })]),
                ]),
                all.stack("I:M", [
                  date("METER NO", "customer.meterNo"),
                  date("CONNECTION TYPE", "customer.connectionType"),
                  date("INSTALLATION DATE-:", "dates.installation"),
                  date("TESTING DATE-:", "dates.giTesting"),
                  date("COMMISSIONING DATE-:", "dates.commissioning"),
                  date("CONVERSION DATE-:", "dates.conversion"),
                ]),
              ]),
            );
          })(),
          {
            type: "drawing",
            source: "isometric",
            h: 318,
            grid: true,
            compass: true,
            legend: "left",
            caption: "ISOMETRIC",
            notesAt: "bottom",
            notesLeft: ["Plumber - {{customer.plumber}}", "Supervisor - {{customer.supervisor}}"],
            notesRight: ["Elbow = {{iso.elbow}}", "Clamp = {{iso.clamp}}", "Nipple = {{iso.nipple}}", "R.No = {{customer.regulatorNo}}"],
          },
          (() => {
            const all = xl("A:M");
            return grid(
              row([all.b("A:M", "MATERIAL DETAILS", { align: "center", size: 8 })], 13),
              row([all.stack("A:F", [...jcMaterials, ...jcTesting]), all.stack("G:I", jcFittings), all.stack("J:M", jcNipples)]),
              row(
                [
                  all.b("A:E", "CONTRACTOR", { valign: "top", size: 8 }),
                  all.b("F:I", "{{settings.consultantShort}}", { valign: "top", size: 8 }),
                  all.b("J:M", "{{settings.clientShort}}", { valign: "top", size: 8 }),
                ],
                42,
              ),
            );
          })(),
        ],
      },
    ],
  },
};

// ---------------------------------------------------------------- JMR / consent (customer)
const giRow = (description: string, size: string, field: string | null, unit: string, bold = false) =>
  row([t(62, description, { bold }), t(16, size), field ? f(12, field, { hand: true, align: "center" }) : t(12, ""), t(10, unit)]);

const jmr: ReportTemplateLayoutDefinition = {
  id: "jmr-customer-consent",
  kind: "jmr",
  level: "customer",
  title: "Customer Consent Form",
  category: "JMR",
  description: "Customer consent, meter and regulator, GI measurements, joint meter reading and signatures.",
  layout: {
    defaults: PBG_DEFAULTS,
    defaultImages: PBG_IMAGES,
    pages: [
      {
        fontSize: 8.5,
        rowH: 22,
        blocks: [
          grid(
            row([b(100, "{{project.client}}", { align: "center", size: 14, upper: true, sub: "{{settings.subtitle}}" })], 44),
            row([b(100, "JMR SHEET/CUSTOMER CONSENT FORM", { align: "center", fill: true })]),
            row([b(22, "CONTRACTOR NAME"), f(38, "project.contractor", { align: "center", bold: true }), b(14, "REPORT NO"), f(26, "customer.reportNoConversion", { align: "center" })]),
            row([b(22, "CHARGE AREA"), f(20, "customer.area", { align: "center" }), b(18, "DATE OF VISIT RFC"), f(14, "dates.rfcVisit", { align: "center" }), b(10, "BP NO"), f(16, "customer.bpNo", { hand: true })]),
            row([b(22, "CUSTOMER NAME"), f(52, "customer.name", { hand: true }), b(10, "PHONE NO"), f(16, "customer.mobile", { hand: true })]),
            row([b(22, "CUSTOMER ADDRESS"), f(78, "customer.address", { hand: true })]),
            row([b(22, "METER NO"), f(20, "customer.meterNo", { hand: true, align: "center" }), b(16, "METER MAKE"), f(14, "settings.meterMake"), b(12, "METER TYPE"), f(16, "customer.meterType", { align: "center" })]),
            row([b(22, "REGULATOR NO"), f(20, "customer.regulatorNo", { hand: true, align: "center" }), b(16, "REGULATOR MAKE"), f(14, "settings.regulatorMake"), b(12, "REGULATOR PRESSURE"), f(16, "customer.regulatorPressure", { align: "center" })]),
            row([b(24, "RISER TESTING PRESSURE"), f(28, "settings.riserTestPressure", { align: "center" }), b(30, "RISER TESTING TIME"), f(18, "settings.riserTestTime", { align: "center" })]),
            row([b(24, "METER TESTING PRESSURE"), f(28, "settings.meterTestPressure", { align: "center" }), b(30, "METER TESTING TIME"), f(18, "settings.meterTestTime", { align: "center" })]),
            row([t(100, "")], 12),
            row([b(100, "GI MEASUREMENT DETAILS", { align: "center", fill: true })]),
            giRow("TF to Regulators", '1"/ 1/2"', "gi.tfToRegulator", "mtr"),
            giRow("GI Common Riser Length Regulator Outlet to Riser Last Point", '1"/3/4"/1/2"', "gi.commonRiser", "mtr"),
            giRow("Total No of houses that can be connected through common riser", "", "gi.commonRiserHouses", "nos"),
            giRow("GI Common Riser Length Per House", '1"/3/4"/1/2"', "gi.commonRiserPerHouse", "mtr"),
            giRow("GI Lateral Length For House ( Tee to Meter Inlet )", '3/4"/1/2"', "gi.lateral", "mtr"),
            giRow("Total GI Length Meter Outlet to Appliance Valve", '1/2"', "gi.outlet", "mtr"),
            giRow("Total GI Length Per House", '1/2"', "gi.half", "mtr"),
            giRow("Extra GI Length ( if any beyond 15mtr)", '1"/3/4"/1/2"', "gi.extra", "mtr", true),
            giRow("Prevailing Rate of Extra GI including GST @18% (Rs./M)", '1"/3/4"/1/2"', "settings.extraGiRate", "Rs."),
            giRow("Amount Payable for Extra GI including GST @18%", "", "gi.extraAmount", "Rs.", true),
          ),
          { type: "remarks", label: "Remarks:", field: "customer.remark", h: 48 },
          grid(
            row([t(100, "")], 12),
            row([b(100, "JOINT METER READING", { align: "center", fill: true })]),
            row([b(22, "CUSTOMER NAME"), f(38, "customer.name", { hand: true }), b(20, "CONVERSION DATE"), f(20, "dates.conversion", { hand: true })]),
            row([b(22, "CUSTOMER ADDRESS"), f(38, "customer.address", { hand: true }), b(20, "METER READING"), f(20, "customer.meterReading", { hand: true })]),
          ),
          { type: "remarks", label: "If No. Reason For Non-Conversion", field: "customer.nonConversionRemark", h: 70 },
          { type: "signatures", parties: ["Customer Representative", "Consultant", "{{settings.clientShort}}", "Contractor"], style: "box", h: 82, images: ["customerSignature"] },
        ],
      },
    ],
  },
};

// ---------------------------------------------------------------- Conversion (customer)
const conversion: ReportTemplateLayoutDefinition = {
  id: "conversion-report",
  kind: "conversion",
  level: "customer",
  title: "JMR Sheet",
  category: "Conversion",
  description: "Gas conversion: customer, meter and regulator, testing, safety checklist, customer signature.",
  layout: {
    defaults: PBG_DEFAULTS,
    defaultImages: PBG_IMAGES,
    pages: [
      {
        fontSize: 7.5,
        blocks: [
          logoHeader(t(68, "NG CONVERSION REPORT\n{{project.client}}", { bold: true, align: "center", size: 11 })),
          grid(
            row([b(20, "CLIENT"), f(80, "project.client")]),
            row([b(20, "CONSULTANT"), f(80, "project.consultant")]),
            row([b(20, "CONTRACTOR"), f(80, "project.contractor")]),
            row([b(20, "RO NO & DATE"), t(80, "{{settings.roNumber}}   {{settings.roDate}}")]),
            row([b(20, "REPORT NO"), f(30, "customer.reportNoConversion"), b(20, "CONVERSION DATE"), f(30, "dates.conversion", { hand: true })]),
            row([b(100, "CUSTOMER DETAILS", { align: "center", fill: true })]),
            row([b(20, "BP / TR NO"), f(30, "customer.bpNo", { hand: true }), b(20, "MOBILE NO"), f(30, "customer.mobile", { hand: true })]),
            row([b(20, "CUSTOMER NAME"), f(30, "customer.name", { hand: true }), b(20, "CONNECTION TYPE"), f(30, "customer.connectionType")]),
            row([b(20, "ADDRESS"), f(80, "customer.address", { hand: true })], 22),
            row([b(20, "CHARGE AREA"), f(80, "customer.area")]),
            row([b(100, "METER & REGULATOR", { align: "center", fill: true })]),
            row([b(20, "METER NO"), f(30, "customer.meterNo", { hand: true }), b(20, "METER MAKE"), f(30, "settings.meterMake")]),
            row([b(20, "METER TYPE"), f(30, "customer.meterType"), b(20, "INITIAL METER READING"), f(30, "customer.meterReading", { hand: true })]),
            row([b(20, "REGULATOR NO"), f(30, "customer.regulatorNo", { hand: true }), b(20, "REGULATOR MAKE"), f(30, "settings.regulatorMake")]),
            row([b(20, "REGULATOR PRESSURE"), f(30, "customer.regulatorPressure"), b(20, "INSTALLATION DATE"), f(30, "dates.installation")]),
            row([b(100, "TESTING", { align: "center", fill: true })]),
            row([b(20, "RISER TESTING PRESSURE"), f(30, "settings.riserTestPressure"), b(20, "RISER TESTING TIME"), f(30, "settings.riserTestTime")]),
            row([b(20, "METER TESTING PRESSURE"), f(30, "settings.meterTestPressure"), b(20, "METER TESTING TIME"), f(30, "settings.meterTestTime")]),
            row([b(20, "COMMISSIONING DATE"), f(30, "dates.commissioning"), b(20, "CONVERSION DATE"), f(30, "dates.conversion")]),
            row([b(100, "CONVERSION CHECK LIST", { align: "center", fill: true })]),
          ),
          {
            type: "checklist",
            numbering: "number",
            answer: "Yes / No",
            labelW: 75,
            items: [
              "Leak test of all joints done with soap solution - no leakage|{{check.leakTest|Yes / No}}",
              "Meter and regulator fixed firmly, isolation valve working|{{check.meterFixed|Yes / No}}",
              "Appliance valve, rubber hose and hose clamps fitted properly|{{check.applianceHose|Yes / No}}",
              "Burner flame checked - blue and steady after conversion|{{check.flame|Yes / No}}",
              "Customer briefed on safe use of PNG and what to do on gas smell|{{check.briefed|Yes / No}}",
              "Emergency contact number sticker provided to the customer|{{check.emergencyNo|Yes / No}}",
              "Warning plate fixed|{{check.warningPlate|Yes / No}}",
            ],
          },
          { type: "remarks", label: "If not converted - reason", field: "customer.nonConversionRemark", h: 36 },
          grid(
            row(
              [
                t(
                  100,
                  "CUSTOMER DECLARATION: The gas connection has been converted to Natural Gas in my presence. The appliance is working properly and the safety precautions have been explained to me.",
                  { size: 7 },
                ),
              ],
              26,
            ),
          ),
          { type: "signatures", parties: ["Customer", ...PARTIES], style: "box", h: 62, images: ["customerSignature"] },
        ],
      },
    ],
  },
};

// ---------------------------------------------------------------- Testing report MDPE + pressure chart (batch)
const SIZES = ["32", "63", "90", "125"] as const;
const testingDetail = (serial: string, label: string, value: LayoutCell) => row([t(6, serial, { align: "center" }), t(40, label), t(4, ":", { align: "center" }), value]);

const testingHeader = logoHeader(b(68, "TESTING REPORT MDPE LINE", { align: "center", size: 11 }), 44);

const testing: ReportTemplateLayoutDefinition = {
  id: "testing-report-mdpe-line",
  kind: "testing",
  level: "batch",
  title: "Testing Report MDPE Line",
  category: "Testing",
  description: "Pneumatic test of a pipeline section (checklist, pipe totals, result) with its pressure observation chart.",
  inputs: [
    { key: "area", label: "Area", type: "text", hint: "e.g. Ambika Nagar, Geeta Nagar" },
    { key: "location", label: "Location", type: "text", hint: "e.g. Mother Teresa main road, Narikel Bari all bylane" },
    { key: "date", label: "Report date", type: "date" },
    { key: "holdingDate", label: "Holding date", type: "date" },
    { key: "result", label: "Result", type: "text", hint: "OK / Not OK" },
    { key: "remarks", label: "Remarks", type: "textarea" },
    { key: "readings", label: "Pressure observation readings", type: "readings" },
  ],
  layout: {
    defaults: PBG_DEFAULTS,
    defaultImages: PBG_IMAGES,
    pages: [
      {
        fontSize: 8.5,
        rowH: 22,
        blocks: [
          testingHeader,
          grid(
            row([b(100, "Project :- {{project.name}}", { align: "center" })]),
            row([t(18, "Client:"), f(82, "project.client")]),
            row([t(18, "Consultant:"), f(82, "project.consultant")]),
            row([t(18, "Contractor:"), f(82, "project.contractor")]),
            row([t(60, "AREA : {{batch.area}}"), t(40, "DATE :  {{batch.date}}")], 20),
            row([t(100, "Location:  {{batch.location}}")], 20),
            row([t(100, "")], 10),
            row([b(100, "PNEUMATIC TESTING REPORT:\nCheck List:-", { align: "center", underline: true })], 24),
          ),
          {
            type: "checklist",
            numbering: "number",
            answer: "Yes / No / NA",
            labelW: 70,
            items: [
              "Flushing : Pipe cleared from water & debris",
              "GI Sleeves / Half round concrete sleeve properly installed",
              "Isolation Valve plugged",
              "All Regulator pieces properly clamped",
              "Isolation Valve in open condition with open end plugged",
              "Videography / Photography (Real Time showing Test Pressure)",
              "Backfilling of soil done after completion of Pressure Testing",
              "Isometric sketch showing complete length of pipeline section including branch line of Pipeline Section under Testing",
            ],
          },
          grid(
            row([t(6, "1", { align: "center" }), t(40, "Sizes of MDPE Pipe"), t(4, ":", { align: "center" }), ...SIZES.map((size) => b(12.5, `${size}MM`, { align: "center" }))]),
            row([t(6, "2", { align: "center" }), t(40, "Total Length of the pipe (as per Isometric sketch)"), t(4, ":", { align: "center" }), ...SIZES.map((size) => f(12.5, `totals.pipe${size}`, { align: "center" }))]),
            testingDetail("3", "Testing Medium", f(50, "settings.mdpeTestMedium", { align: "center", bold: true })),
            testingDetail("4", "Testing Pressure", f(50, "settings.mdpeTestPressure", { align: "center", bold: true })),
            testingDetail("5", "Pressure Gauge Make/ No", f(50, "settings.mdpeGaugeMakeNo", { align: "center", bold: true })),
            testingDetail("6", "Gauge calibration validity", f(50, "settings.mdpeGaugeValidity", { align: "center", bold: true })),
            testingDetail("7", "Holding Time", f(50, "settings.mdpeHoldingTime", { align: "center", bold: true })),
            testingDetail("8", "Holding Date", f(50, "batch.holdingDate", { align: "center", bold: true })),
            testingDetail("9", "Result", f(50, "batch.result", { align: "center", bold: true })),
          ),
          { type: "remarks", label: "REMARKS:", field: "batch.remarks", h: 56 },
          { type: "signatures", parties: PARTIES, style: "signNameDate", h: 104 },
        ],
      },
      {
        fontSize: 8.5,
        blocks: [
          testingHeader,
          grid(row([b(100, "PRESSURE OBSERVATION CHART", { align: "center", underline: true })], 20)),
          {
            type: "table",
            source: "readings",
            columns: [
              { text: "SL. NO.", w: 10, align: "center" },
              { text: "DATE", w: 22, align: "center" },
              { text: "TIME", w: 28, align: "center" },
              { text: "Reading(kg/cm2)", w: 40, align: "center" },
            ],
            minRows: 25,
            rowH: 20,
          },
          { type: "remarks", label: "REMARKS:", h: 40 },
          { type: "signatures", parties: PARTIES, style: "signNameDate", h: 96 },
        ],
      },
    ],
  },
};

// ---------------------------------------------------------------- Pre-commissioning (batch: area / phase)
const preCommissioning: ReportTemplateLayoutDefinition = {
  id: "pre-commissioning-report",
  kind: "pre_commissioning",
  level: "batch",
  title: "Pre-Commissioning Report",
  category: "Pre-Commissioning",
  description: "N2 purging, PE pipe tested and flushed (totals by size), valve chambers and readiness checklist for an area.",
  inputs: [
    { key: "phase", label: "Phase", type: "text", hint: "e.g. 1st PHASE" },
    { key: "location", label: "Location", type: "text" },
    { key: "purgingDate", label: "Purging date", type: "date", hint: "Blank = latest purging date from the LMC records" },
    { key: "cylinders", label: "Nitrogen cylinders consumed", type: "text", hint: "e.g. 23.5 NOS" },
    { key: "testingDate", label: "Date of pneumatic testing", type: "date", hint: "Blank = latest testing date from the LMC records" },
    { key: "chambers125", label: "Valve chambers 125MM", type: "number" },
    { key: "chambers90", label: "Valve chambers 90MM", type: "number" },
    { key: "chambers63", label: "Valve chambers 63MM", type: "number" },
    { key: "chambers32", label: "Valve chambers 32MM", type: "number" },
    { key: "chambers20", label: "Valve chambers 20MM", type: "number" },
  ],
  layout: {
    defaults: PBG_DEFAULTS,
    defaultImages: PBG_IMAGES,
    pages: [
      {
        fontSize: 10,
        rowH: 22,
        blocks: [
          { type: "title", text: "{{batch.phase}}", align: "right", size: 12, bold: true },
          { type: "title", text: "PRE-COMMISSIONING REPORT", align: "center", size: 13, underline: true, bold: true, space: 12 },
          {
            type: "grid",
            plain: true,
            rows: [
              row([b(18, "Project"), f(82, "project.name")]),
              row([b(18, "Client"), f(82, "project.client")]),
              row([b(18, "Consultant:"), f(82, "project.consultant")]),
              row([b(18, "Contractor"), f(82, "project.contractor")]),
              row([b(18, "Location"), f(82, "batch.location", { underline: true })]),
            ],
          },
          { type: "spacer", h: 6 },
          grid(
            row([b(8, "S. No"), b(32, "Description"), b(60, "Details", { align: "center" })]),
            row([t(8, "1."), t(32, "N2 Purging Detail"), t(26, "Purging Date: -"), f(34, "batch.purgingDate", { align: "right" })]),
            row([t(8, ""), t(32, ""), t(26, "Number of nitrogen cylinder consumed: -"), f(34, "batch.cylinders", { align: "right" })]),
            row([t(8, "2."), t(32, "Length of PE Pipe Pneumatically Tested and flushed as well as cleaned (m)"), t(26, "Date of Pneumatic testing: -"), f(34, "batch.testingDate", { align: "right" })], 28),
            row([t(8, ""), t(32, ""), t(26, "Type/size"), ...["125", "90", "63", "32", "20"].map((size) => b(6.8, `${size}MM`, { align: "center", size: 8 }))]),
            row([t(8, ""), t(32, ""), t(26, "Length of Pipe"), ...["125", "90", "63", "32", "20"].map((size) => f(6.8, `totals.pipe${size}`, { align: "center", size: 7.5 }))]),
            row([t(8, ""), t(32, ""), t(26, "Total Length"), b(34, "{{totals.pipeAll}} MTR", { align: "center", size: 13 })]),
            row([t(8, "3."), t(58, "No of PE Isolation Valve Chamber (in Nos.): -"), ...["125", "90", "63", "32", "20"].map((size) => f(6.8, `batch.chambers${size}`, { align: "center" }))]),
            row([t(8, "4."), t(92, "Check List: -")]),
          ),
          {
            type: "checklist",
            numbering: "letter",
            answer: "Yes / No",
            labelW: 56,
            rowH: 25,
            colon: false,
            answerAlign: "left",
            items: [
              "Isolation valve plugged|Yes / No /NA",
              "Any Exposed Pipe",
              "RCC/Plate/Pole Markers installation",
              "Charging Tools available",
              "As-built Drawing",
              "Certificates confirming nitrogen available",
              "Fire Extinguisher / Gas Detector",
              "Sleeves / half round filled with sand|Yes / No/NA",
              "Valve Chamber construction done|Yes / No/NA",
              "Safety equipment /First Aid available",
              "Emergency Nos. provided to the society|Yes / No / NA",
            ],
          },
          { type: "signatures", parties: PARTIES, style: "plain", h: 90 },
        ],
      },
    ],
  },
};

// ---------------------------------------------------------------- GCD PE report (batch: lane)
/*
 * Cell for cell as the client's GC sheet (JYADUL GC workbook, "GC-DJB-HN-N"): its column widths
 * (2.66 each, AL 4.33), merged cells, row heights and font sizes (x 0.88, its print scale), wording.
 */
const letter = (index: number): string => (index < 26 ? String.fromCharCode(65 + index) : letter(Math.floor(index / 26) - 1) + String.fromCharCode(65 + (index % 26)));
const GC_LETTERS = Array.from({ length: 54 }, (_, index) => letter(index));
const gcColW = (letter: string) => (letter === "AL" ? 4.33 : 2.66);
const gcW = (range: string) => {
  const [from, to = from] = range.split(":");
  return GC_LETTERS.slice(GC_LETTERS.indexOf(from), GC_LETTERS.indexOf(to) + 1).reduce((acc, letter) => acc + gcColW(letter), 0);
};
/** Cell builders for GC columns `range` inside a parent span. */
const gcx = (parent: string) => {
  const pct = (range: string) => (gcW(range) / gcW(parent)) * 100;
  return {
    t: (range: string, text: string, extra: CellExtra = {}) => t(pct(range), text, extra),
    b: (range: string, text: string, extra: CellExtra = {}) => b(pct(range), text, extra),
    f: (range: string, field: string, extra: CellExtra = {}) => f(pct(range), field, { align: "center", ...extra }),
    stack: (range: string, rows: LayoutRow[]): LayoutCell => ({ w: pct(range), stack: rows }),
    image: (range: string, image: LayoutCell["image"]): LayoutCell => ({ w: pct(range), image }),
  };
};
/** The sheet's row heights (points) at its print scale. */
const GC_H = (points: number) => points * 0.88;
/** The sheet's font sizes at its print scale. */
const GC_F = (points: number) => points * 0.88;

const gcPe: ReportTemplateLayoutDefinition = {
  id: "gc-report",
  kind: "gc_pe",
  level: "customer",
  title: "Ground Connection (GC) Report",
  category: "GC",
  description: "Ground Connection (GCD PE) report as the client's GC sheet, with the customer's GPS: header with the customers' totals by the sheet's formulas (20 mm = under + above GC, RCC = TF, hard rock = PCC x 0.4), the lane sketch, signatures.",
  inputs: [
    { key: "reportNo", label: "Report no.", type: "text", hint: "e.g. GC-DJB-HN-1" },
    { key: "location", label: "Address / lane", type: "text" },
    { key: "date", label: "Date", type: "date", hint: "Blank: the customer's installation date" },
    { key: "layingType", label: "BP no. / laying type", type: "text", hint: "Blank: the customer's BP no. (one customer)" },
    { key: "meterNo", label: "Meter no.", type: "text", hint: "Blank: the customer's meter no. (one customer)" },
    { key: "mainPipe", label: "Main pipe size (mm)", type: "text", hint: "e.g. 32 or 63 (blank: from the customers' pipe records)" },
    { key: "sketch", label: "Lane sketch photo / scan (optional: else drawn from the customers)", type: "image" },
  ],
  layout: {
    defaults: PBG_DEFAULTS,
    defaultImages: PBG_IMAGES,
    pages: [
      {
        landscape: true,
        fontSize: GC_F(11),
        rowH: GC_H(22),
        blocks: [
          (() => {
            const all = gcx("A:BB");
            const mid = gcx("K:AP");
            const right = gcx("AQ:BB");
            const lower = gcx("A:AA");
            const totals = gcx("AB:BB");
            const line = (text: string, h: number) => row([mid.b("K:AP", text, { size: GC_F(11) })], GC_H(h));
            const pair = (a: string, af: string, c: string, cf: string, e: string, ef: string, h: number) =>
              row(
                [
                  totals.b("AB:AD", a, { size: GC_F(10), align: a.startsWith("TF") ? "center" : "left" }),
                  totals.f("AE:AI", af),
                  totals.b("AJ:AL", c, { size: GC_F(10), align: "center" }),
                  totals.f("AM:AP", cf),
                  totals.b("AQ:AU", e, { size: GC_F(10), align: "center" }),
                  totals.f("AV:BB", ef),
                ],
                GC_H(h),
              );
            return grid(
              row(
                [
                  all.image("A:J", "consultantLogo"),
                  all.stack("K:AP", [
                    line("CLIENT               : {{project.client}}", 20.25),
                    line("CONSULTANT   : {{project.consultant}}", 18),
                    line("CONTRACTOR   : {{project.contractor}}", 18.75),
                    line("RO NO & DATE-:{{settings.roNumber}}  DATED: {{settings.roDate}}", 19.5),
                    row([mid.b("K:AP", "GCD PE REPORT", { align: "center", size: GC_F(18) })], GC_H(24)),
                  ]),
                  all.stack("AQ:BB", [
                    row([right.image("AQ:BB", "clientLogo")], GC_H(20.25 + 18 + 18.75 + 19.5)),
                    row([right.b("AQ:AU", "REPORT NO", { align: "center" }), right.f("AV:BB", "batch.reportNo", { bold: true, size: GC_F(14) })], GC_H(24)),
                  ]),
                ],
                GC_H(20.25 + 18 + 18.75 + 19.5 + 24),
              ),
              row(
                [
                  all.b("A:J", "BP NO-", { size: GC_F(10) }),
                  all.f("K:Q", "gc.bpNo"),
                  all.b("R:V", "DATE", { align: "center" }),
                  all.f("W:AA", "gc.date", { bold: true }),
                  all.b("AB:AG", "METER NO", { align: "center" }),
                  all.f("AH:AP", "gc.meterNo"),
                  all.b("AQ:AU", "PCC", { align: "center", size: GC_F(10) }),
                  all.f("AV:BB", "gc.pcc"),
                ],
                GC_H(22.5),
              ),
              row([
                all.stack("A:AA", [
                  row([lower.b("A:J", "COSTOMER NAME-", { valign: "top" }), lower.f("K:AA", "gc.name", { align: "left", valign: "top" })], GC_H(24 + 25.5)),
                  row([lower.b("A:J", "ADDRESS-", { valign: "top" }), lower.f("K:AA", "gc.address", { align: "left", valign: "top" })], GC_H(27.75 + 27)),
                ]),
                all.stack("AB:BB", [
                  pair("20MM", "gc.pipe20", "COUPLER 32/20MM", "gc.coupler32to20", "RCC/NALA CROSSHING", "gc.rcc", 24),
                  pair("32MM", "gc.pipe32", "SAD 32/20MM", "gc.saddle32to20", "PAVER BLOCKS", "gc.paver", 25.5),
                  pair("63MM", "gc.pipe63", "SAD 63/20M", "gc.saddle63to20", "HARD ROCK (Cu M)", "gc.hardRock", 27.75),
                  pair('TF 1/2"/1"', "gc.tf", "TEE 32/20MM", "gc.tee32to20", "MALWA", "gc.malwa", 27),
                ]),
              ]),
            );
          })(),
          // The sheet's sketch rows (57 x 6 pt), a little less so the page holds the signatures (A4 with margins).
          { type: "drawing", source: "sketch", h: GC_H(57 * 6) - 20 },
          (() => {
            const all = gcx("A:BB");
            return grid(
              row([all.b("A:N", "CONTRACTOR-:", { align: "center", valign: "top" }), all.b("O:AF", "{{settings.consultantShort}}-:", { align: "center", valign: "top" }), all.b("AG:BB", "{{settings.clientShort}}-:", { align: "center", valign: "top" })], GC_H(18)),
              row([all.t("A:N", ""), all.t("O:AF", ""), all.t("AG:BB", "")], GC_H(46.5)),
            );
          })(),
        ],
      },
    ],
  },
};

// ---------------------------------------------------------------- GI summary sheet (batch)
/*
 * The client's "INDIVIDUAL SUMMARY SHEET" (SAP BILL workbook, sheet INDIVIDUAL): header lines,
 * one row per customer with GI pipe / valves / regulators / warning plate, TOTAL row. A4 landscape.
 */
/**
 * Column widths (A:R) after the client's INDIVIDUAL sheet (20.6, 17.9, 25.7, 56.1, 11...), with
 * LOCALITY a little narrower so dates, meter numbers and the narrow columns fit on A4.
 */
const GI_COLS = [17, 15, 21, 30, 13, 15, 14, 11, 10, 10, 12.5, 12.5, 12.5, 12.5, 13, 13, 13, 11];
const giW = (from: number, to = from) => (GI_COLS.slice(from, to + 1).reduce((acc, w) => acc + w, 0) / GI_COLS.reduce((acc, w) => acc + w, 0)) * 100;
const GI_HEAD = (text: string, size = 8) => row([b(100, text, { size })], 11.5);

const giSummary: ReportTemplateLayoutDefinition = {
  id: "gi-summary-sheet",
  kind: "gi_summary",
  level: "customer",
  title: "GI Summary Sheet",
  category: "GI",
  description: "Individual summary sheet of laying & GI (1/2\" / 3/4\" / 1\" GI pipe, isolation and appliance valves, regulators, warning plates) for a group of customers, as the client's INDIVIDUAL sheet with a TOTAL row.",
  inputs: [{ key: "sheetNo", label: "Summary sheet no.", type: "text", hint: "e.g. 01 (prints INDIVIDUAL SUMMARY SHEET-01)" }],
  layout: {
    defaults: PBG_DEFAULTS,
    defaultImages: PBG_IMAGES,
    pages: [
      {
        landscape: true,
        fontSize: 6.5,
        rowH: 14,
        blocks: [
          // As the client's sheet: MECON logo (A:B) | header lines (C:M) | client logo (N:R).
          grid(
            row(
              [
                { w: giW(0, 1), image: "consultantLogo" },
                {
                  w: giW(2, 12),
                  stack: [
                    GI_HEAD("CLIENT               : {{project.client}}"),
                    GI_HEAD("CONSULTANT   : {{project.consultant}}"),
                    GI_HEAD("CONTRACTOR   : {{project.contractor}}"),
                    GI_HEAD("LOA NO & DATE {{settings.loaNumber}} {{settings.loaDated}}"),
                    GI_HEAD("RO NO & DATE {{settings.roNumber}} {{settings.roDated}}"),
                    row([b(100, "INDIVIDUAL SUMMARY SHEET-{{batch.sheetNo}}", { align: "center", size: 9.5 })], 13.5),
                  ],
                },
                { w: giW(13, 17), image: "clientLogo" },
              ],
              11.5 * 5 + 13.5,
            ),
            row([b(100, 'SUMMARY OF LAYING & GI  - 1/2"/3/4"/1" GI PIPE LINE', { align: "center", size: 8 })], 12),
          ),
          {
            type: "table",
            source: "gi",
            totalRow: true,
            totalSpan: 7,
            totalSize: 9.5,
            totalH: 24,
            headSize: 5.6,
            headH: 52,
            rowH: 14,
            columns: [
              { text: "REPORT NO", w: giW(0) },
              { text: "TR. NO.", w: giW(1) },
              { text: "COSTOMER NAME", w: giW(2) },
              { text: "LOCALITY", w: giW(3) },
              { text: "METER NO", w: giW(4) },
              { text: "INSTALLATION\nDATE", w: giW(5) },
              { text: "COMMISNING\nDATE", w: giW(6) },
              { text: "TOTAL GI PIPE 1/2''", w: giW(7) },
              { text: "GI PIPE 3/4''", w: giW(8) },
              { text: "GI PIPE 1''", w: giW(9) },
              { text: "ISOLATION\nVALVE 1/2''", w: giW(10) },
              { text: "ISOLATION\nVALVE 3/4''", w: giW(11) },
              { text: "ISOLATION\nVALVE 1''", w: giW(12) },
              { text: "APPLIANCE\nVALVE 1/2", w: giW(13) },
              { text: "REGULATOR\n6BAR-\n100MBAR", w: giW(14) },
              { text: "REGULATOR\n6BAR-\n21MBAR", w: giW(15) },
              { text: "REGULATOR\n100MBAR-\n21MBAR", w: giW(16) },
              { text: "WARNING\nPLATE", w: giW(17) },
            ],
          },
        ],
      },
    ],
  },
};

/** Built-in templates, customer reports first. */
export const BUILTIN_REPORT_TEMPLATES: ReportTemplateLayoutDefinition[] = [jmr, jobCard, conversion, testing, preCommissioning, gcPe, giSummary];
