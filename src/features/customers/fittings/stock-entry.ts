import { round2 } from "@/lib/format";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

/** What saving a customer or drawing did to the stock (the server enters the material as the plumber's consumption). */
export type StockEntry = {
  state: "entered" | "unchanged" | "noPlumber" | "byHand" | "failed";
  plumberName?: string | null;
  posted?: number;
  removed?: number;
  missing?: string[];
  short?: { name: string; qty: number; unit: string; plumberName?: string }[];
  /** The GC plumber, when the GC material went to them. */
  gcPlumberName?: string;
  /** GI material left out: the customer has no plumber, only the GC one is named. */
  noPlumberFor?: string[];
  byHand?: string[];
  /** The 20 mm MDPE pipe was entered by hand for this customer: left out, the rest went in. */
  pipeByHand?: string;
  /** The 20 mm pipe has metres but this save didn't enter it: enter it with the button, ticked. */
  pipeNotEntered?: string;
};

const names = (list: string[]) => `${list.slice(0, 3).join(", ")}${list.length > 3 ? ` and ${list.length - 3} more` : ""}`;

/** The message after a save, and the inventory lists read again. */
export function showStockEntry(entry: StockEntry | null | undefined, queryClient: QueryClient) {
  if (!entry) return;
  const LONG = { duration: 12_000 };
  if (entry.state === "noPlumber") {
    toast.warning("Material not entered in stock: this customer has no plumber. Pick the plumber and save.", LONG);
    return;
  }
  if (entry.state === "failed") {
    toast.warning("Saved, but the material couldn't be entered in stock. Use \"Enter in the stock sheet\" on the customer.", LONG);
    return;
  }
  if (entry.pipeNotEntered) {
    toast.warning(`20 mm pipe stock mein nahi gayi (${entry.pipeNotEntered}). 'Enter in the stock sheet' se tick karke daalo.`, LONG);
  }
  if (entry.pipeByHand) {
    toast.warning(`${entry.pipeByHand} not entered: it is already entered by hand for this customer, so it isn't counted twice.`, LONG);
  }
  if (entry.state === "byHand") {
    toast.warning(`Stock not changed: ${names(entry.byHand ?? [])} already entered by hand for this customer. Delete that entry in Inventory first if the customer's list should count.`, LONG);
    return;
  }
  void queryClient.invalidateQueries({ queryKey: ["materials"] });
  void queryClient.invalidateQueries({ queryKey: ["inventory", "overview"] });
  if (entry.state === "entered") {
    toast.success(entry.posted ? `Stock: ${entry.posted} item${entry.posted === 1 ? "" : "s"} entered as ${entry.plumberName}'s consumption${entry.gcPlumberName ? `, the GC as ${entry.gcPlumberName}'s` : ""}` : "Stock: the removed material was taken back");
  }
  if (entry.noPlumberFor?.length) toast.warning(`Not entered in stock, the customer has no plumber: ${names(entry.noPlumberFor)}. Pick the plumber on the Customer tab and save.`, LONG);
  if (entry.missing?.length) toast.warning(`Not in the stock master, so not entered: ${names(entry.missing)}`, LONG);
  // One message for each plumber who holds too little.
  for (const plumber of new Set((entry.short ?? []).map((item) => item.plumberName ?? entry.plumberName))) {
    const short = (entry.short ?? []).filter((item) => (item.plumberName ?? entry.plumberName) === plumber);
    toast.warning(`${plumber} holds too little: ${names(short.map((item) => `${item.name} (${round2(item.qty)} ${item.unit} short)`))}. Issue it from the Store Issue Book.`, LONG);
  }
}
