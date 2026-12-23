/**
 * What changed in each desktop version, newest first: shown on the "What's New" page and once
 * after an update. Add an entry with every release (same version as package.json).
 */
export type ChangelogEntry = { version: string; date: string; items: { title: string; detail?: string }[] };

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: "0.2.46",
    date: "2026-12-23",
    items: [
      { title: "RA bills in tables", detail: "Each RA bill opens on its sheets in the client's order (marker summary, laying, commissioning, final summary, SIV, FIM, AOM, AOP, MOP) as tables with grouped headings, sections with subtotals and click-to-sort; the Excel download keeps the client's exact workbook." },
      { title: "Bill documents as PDF", detail: "GST invoice, covering letter, check list and bill sticker: a button each, preview first, then download." },
      { title: "RA bills: payments, lock, edit", detail: "The RA Bills list shows received and pending, records a payment and locks a bill; Edit corrects the RA no., period and invoice. The Payments tab is gone (it is on RA Bills now)." },
      { title: "Import pages", detail: "Billing (Bill / HN Billing) has an Import; the client's Excel bill imports on the same page (review every row, correct a rate); GI & Laying and GC moved into the project, each with Import." },
      { title: "SIVs from Inventory", detail: "PBG receipts in Inventory (with the project picked) show as the bill's SIVs by themselves." },
      { title: "Contract details in Project → Reports", detail: "Our company's details are in Settings; Client Billing keeps RA Bills and Schedule of Rates." },
      { title: "Tables", detail: "Numbers centred, amounts always with paise, headings in whole words; blank cells stay at the bottom when sorting." },
    ],
  },
  {
    version: "0.2.45",
    date: "2026-12-22",
    items: [
      { title: "Network Map: share a view-only link", detail: "Share makes a link (7 days to 1 year) that anyone can open without login: lines and marks only." },
      { title: "Network Map: lines from the HDD shots", detail: "A line without a drawn route is drawn solid through its shots' pits; Reset to shots puts a drawn route back." },
      { title: "Network Map: marks as rows, undo, pipe dialog", detail: "Each mark is a row (with its tick) under its line or area; Undo / Ctrl+Z for routes and marks; a click on a pipe opens its dialog; new mark icons; Draw line in the map toolbar; the sidebar folds on the map and the isometric drawing." },
      { title: "Billing Markers from the map", detail: "The Markers and Final Summary tabs count the marks placed on the Network Map." },
      { title: "MDPE lines: road name + area", detail: "The line form has Road name and Area; LOA no. comes from the project (Reports tab); shot rows show the pits' lat / long." },
      { title: "Flat white buttons", detail: "Header buttons without borders, as the rest of the app." },
    ],
  },
  {
    version: "0.2.44",
    date: "2026-12-22",
    items: [
      { title: "Billing location as the client writes it", detail: "MDPE Laying, Markers and Final Summary show ROAD,AREA (e.g. RUPKONWAR PATH,DOWNTOWN); new map marks take the same." },
      { title: "Maps open on All names", detail: "Map tools and layer buttons no longer show over dialogs." },
    ],
  },
  {
    version: "0.2.43",
    date: "2026-12-22",
    items: [
      { title: "Client Billing in the client's sheets", detail: "Tabs GI & Laying, GC, MDPE Laying, Markers and Final Summary, each a list with totals at the bottom and Export in the client's Excel format." },
      { title: "Network Map marks", detail: "Ball valves (by size), note pins, valve chambers, route and pole markers on the map, area-wise; they feed the Markers sheet. Lines can be extended from either end and bent." },
      { title: "Network Map PDF", detail: "Street or satellite map behind the lines, marks with their icons and counts, line names along the lines." },
      { title: "Better free maps", detail: "Clean, Detailed, All names and Satellite with labels." },
      { title: "Import GC data per project", detail: "Project → Import GC data: download the template with the project's customers, or upload the client's GC sheet; check what changes, then import." },
      { title: "GI / GC / pre-commissioning done by themselves", detail: "GI done when the GI pipe is filled, GC done when 4 MTR under / above GC is filled." },
      { title: "Smaller fixes", detail: "Meter tab before GI; GC Pipeline 32 / 63 / 90 / 125 mm; customer Save stays on the page; table headings in capitals; no Billed stage." },
    ],
  },
  {
    version: "0.2.42",
    date: "2026-12-22",
    items: [
      { title: "Customer page in clear tabs", detail: "CUSTOMER, SURVEY, GI (GI Pipe, Isometric Drawing, GI Material), GC (GC Pipeline, GC Work, GC Fittings, GC Drawing), METER, REPORTS, PHOTOS, NOTES, HISTORY." },
      { title: "GI Material in one list", detail: "Valves, regulators, warning plate and fittings from the stock list in one place; the job card and GI summary read them from here." },
      { title: "GC Pipeline and GC Work", detail: "32 / 63 mm length with one laying, testing and purging date; GC Work names as on the GC report, with what the report prints under it." },
      { title: "Ground Connection (GC) report per customer", detail: "As the client's GC sheet (formulas, LAT / LONG), with the client's house picture; Excel too. GC Drawing editor per customer: grid like the sheet, right-click menu, stretch, draw outside the box." },
      { title: "GI Summary Sheet per customer", detail: "The client's INDIVIDUAL summary sheet, PDF and Excel." },
      { title: "Meter: Conversion Checklist (JMR Sheet)", detail: "RFC visit and checks 1-6 in their own box; warning plate comes from GI Material." },
      { title: "Client Billing", detail: "Billing has a third tab for bills raised to the client, the same screens as Bill and HN Billing." },
      { title: "HDD sheet and AS GRAPH fixes", detail: "Exit pit clear of the bore, side roads only on their side; a short line's AS GRAPH spreads across the sheet." },
      { title: "Lists: copy text from a row", detail: "Selecting text in a row no longer opens it." },
    ],
  },
  {
    version: "0.2.41",
    date: "2026-12-13",
    items: [
      { title: "Isometric fills the customer", detail: "Saving an isometric drawing puts its material (GI pipe, valves, fittings) into the customer's blank fields; typed values stay." },
      { title: "Fittings: Add from the drawing", detail: "Customer edit > Fittings & Accessories shows how many fittings the drawing counts and adds the missing ones with one click." },
    ],
  },
  {
    version: "0.2.40",
    date: "2026-12-13",
    items: [
      { title: "HDD shot: AS GRAPH tab", detail: "Shows the line's AS GRAPH (with this shot as you edit it) and downloads it as PNG, PDF, DXF (AutoCAD) or prints it." },
      { title: "Fittings on the shot", detail: "The AS GRAPH tab lists the fittings / marks at their distance with the stock material, for the AS GRAPH and its bill of materials; offsets and names come from the Rods tab." },
    ],
  },
  {
    version: "0.2.39",
    date: "2026-12-13",
    items: [
      { title: "Job card in the client's format", detail: "MATERIAL DETAILS in three parts as the client's Excel card: GI pipe, valves and regulator with the testing details under them; fittings by size; pipe nipples and reducing fittings, then any other fittings." },
      { title: "Isometric: draw the pipe where you want", detail: "A pipe is drawn as long as you pull it with the mouse; the metres you type no longer change its drawn length. A pipe can't be drawn over another pipe. Smaller grid boxes." },
      { title: "Isometric: nipples", detail: "The length box has N 2\", N 3\", N 4\" (0.05 / 0.08 / 0.10 m): counted in the GI pipe and as a GI nipple." },
      { title: "HDD shot: Shot, Rods, AS GRAPH", detail: "The A3 bore plan is gone; report no., machine name and road name are on the Shot tab, the stations and Open AS GRAPH on the AS GRAPH tab, and Pipe along on the Rods tab." },
      { title: "PBG HDD sheet plan as the Excel", detail: "The road between its edges with ROAD CENTRE, the pipe along one edge, landmarks outside the road with their offsets, bold ENTRY PIT / EXIT PIT." },
      { title: "AS GRAPH as the client's drawing", detail: "All jobs end to end on one road strip with readings, names, EP and GPS, each job's ELEVATION under it; download as DXF for AutoCAD." },
      { title: "MDPE line: PO / LOA no.", detail: "The line's PO no. is printed as LOA NO on the HDD sheet." },
    ],
  },
  {
    version: "0.2.38",
    date: "2026-12-12",
    items: [
      { title: "Each material sets how it is drawn", detail: "Inventory > a material's menu > Isometric drawing: its symbol, size and group in the isometric picker. A renamed material keeps its drawings and customers." },
      { title: "Your own drawing symbols", detail: "Inventory > Drawing symbols: upload a picture (the background is taken off) and use it for any material." },
      { title: "Archive materials", detail: "A material that is used can be archived instead of deleted: it leaves the pickers but old drawings and reports keep it. \"Show archived\" in Inventory brings it back." },
      { title: "AS GRAPH fittings from stock", detail: "A station's fitting is picked from the MDPE stock list (its size comes with it), and the bill of materials lists every size marked." },
      { title: "GCD PE lane sketch", detail: "The report draws the lane by itself: the pipe, one house per customer in order along the lane and the gas flow. A photo / scan can still be used instead." },
      { title: "Fittings showing \"true\"", detail: "Fittings saved as true by old app versions now count as 1." },
    ],
  },
  {
    version: "0.2.37",
    date: "2026-12-12",
    items: [
      { title: "Undo in more places", detail: "Deleting a supervisor / user, several staff at once, a complaint, a bill payment, a wage record, an MDPE line or HDD shot, a report, an announcement, or a project plan / DPR now shows Undo too, and they can be restored from the Recycle Bin for 30 days." },
      { title: "Plumber balance adds up", detail: "One line per plumber, material and source: material issued centrally and used at a customer's project no longer show as two lines with a minus balance." },
      { title: "Isometric picker", detail: "The 1\" reducer elbows, sockets and the 3/4\" x 1\" reducer tee, and an Others group with every other fitting in the stock list." },
      { title: "Isometric tags", detail: "Accessories (regulator bushing / adaptor, Others) are tagged X; A is the appliance valve." },
    ],
  },
  {
    version: "0.2.36",
    date: "2026-12-12",
    items: [
      { title: "Undo", detail: "After deleting a bill, payment, material, customer, project, plumber or staff member, or deleting / editing an inventory entry, an Undo button shows for 10 seconds." },
      { title: "Job card like the client's card", detail: "Material details on the left (the customer's fittings carry on as more rows), testing details on the right." },
      { title: "Map: no more hidden pins", detail: "Pins close together show as a round badge with the count (click to zoom in); names show only where they don't cover another." },
      { title: "Table columns resize properly", detail: "Dragging a column edge changes that column by exactly what you drag. Columns > Reset to default brings the default widths back." },
      { title: "Isometric: appliance valve", detail: "Drawn as the blue down arrow with A, as on the client's sheets." },
      { title: "Materials can be deleted", detail: "Once all of a material's entries are deleted, the material can be deleted too (it comes back with its history from the Recycle Bin)." },
    ],
  },
  {
    version: "0.2.35",
    date: "2026-12-12",
    items: [
      { title: "Updates page", detail: "From the user menu (click your name in the sidebar): your version, the latest one, \"Check for updates\", and a download link for the installer if an update does not install by itself." },
      { title: "Update banner", detail: "When a new version comes, a bar on top shows its download and then \"Restart and update\"." },
      { title: "What's new", detail: "What changed in each version, on the Updates page and once after every update." },
    ],
  },
  {
    version: "0.2.34",
    date: "2026-12-12",
    items: [
      { title: "MDPE / HDD page", detail: "Its own page in the sidebar: pick the project, then add lines, HDD shots, the PBG depth graph sheet and the AS GRAPH." },
      { title: "App version in the sidebar", detail: "The version you are on shows under your name, and in the user menu." },
      { title: "Updates show their progress", detail: "\"Restart now\" on an update shows the installer's progress and opens the app when it is done." },
      { title: "More MDPE materials", detail: "MDPE pipe 125 / 32 / 20 mm, transition fittings, isolation and ball valves are in the stock list." },
    ],
  },
  {
    version: "0.2.33",
    date: "2026-12-12",
    items: [
      { title: "Inventory: Edit and Delete entries", detail: "Editing an entry updates it in place and Delete removes it from the registers; the old values stay in Transaction History." },
      { title: "MDPE fittings from the stock list", detail: "A customer's MDPE fittings (saddles, tees, couplers...) are picked from the stock materials, like the GI fittings." },
      { title: "GC PE report", detail: "Totals for SAD 63/20 mm and TEE 32/20 mm, as on the client's sheet." },
      { title: "Isometric: inlet and outlet GI", detail: "The pipe up to the meter is the inlet and after the meter the outlet, in every size." },
      { title: "Billing messages in rupees", detail: "Amounts in warnings show as ₹1,15,000." },
      { title: "One-click installer", detail: "Installing no longer asks for a folder; the app opens when it is done." },
    ],
  },
  {
    version: "0.2.31",
    date: "2026-12-09",
    items: [
      { title: "Dashboard", detail: "Stock Alerts count only materials at or under a reorder level that is set (or below zero); Billing Pending shows everything still to be received." },
      { title: "HDD sheet as the client's Excel", detail: "A4 PBG depth graph sheet with the rod table, plan with landmarks and offsets, and an importer for the old Excel files." },
      { title: "Job card like the paper card", detail: "Fittings from the customer's list, testing date, holding time and the pressure chart." },
      { title: "Expenses without customers", detail: "Expenses are booked against the project only." },
    ],
  },
];

export const changelogFor = (version: string) => CHANGELOG.find((entry) => entry.version === version);
