import { Tabs, TabsTrigger } from "@/components/ui/tabs";
import { ScrollableTabsList } from "./ScrollableTabsList";

/**
 * Underline tabs on one line: when they don't fit they scroll (with arrows)
 * instead of wrapping onto the content below. The caller draws any border.
 */
export function UnderlineTabs({
  items,
  active,
  onChange,
}: {
  items: Array<{ id: string; label: string }>;
  active: string;
  onChange: (id: string) => void;
}) {
  return (
    <Tabs value={active} onValueChange={(value) => value && onChange(String(value))} className="min-w-0">
      <ScrollableTabsList className="border-b-0">
        {items.map((item) => (
          <TabsTrigger key={item.id} value={item.id}>
            {item.label}
          </TabsTrigger>
        ))}
      </ScrollableTabsList>
    </Tabs>
  );
}
