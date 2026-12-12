"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { materialsApi } from "../../services/materials.service";
import {
  ArchiveIcon,
  ArrowClockwiseIcon,
  ArrowsLeftRightIcon,
  CaretDownIcon,
  DotsThreeVerticalIcon,
  PlusIcon,
  TrashIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Material } from "../../types/material.types";
import { MaterialDrawer } from "./MaterialDrawer";
import { MaterialItemDrawer } from "./MaterialItemDrawer";
import { MaterialDrawingDialog } from "./MaterialDrawingDialog";
import { DeleteImpactDialog } from "@/components/shared/DeleteImpactDialog";
import { useDeleteMaterial, useMaterialDeleteImpactQuery } from "../../hooks/useMaterials";

const TRANSACTION_MENU = [
  { type: "purchase", label: "Add Purchase", icon: <PlusIcon size={14} /> },
  { type: "pbg_issue", label: "PBG Receipt", icon: <PlusIcon size={14} /> },
  { type: "issue", label: "Issue Material", icon: <UploadSimpleIcon size={14} /> },
  { type: "return", label: "Return Material", icon: <ArrowClockwiseIcon size={14} /> },
  { type: "adjustment", label: "Adjust Balance", icon: <ArrowsLeftRightIcon size={14} /> },
] as const;

export function InventoryActions({ material }: { material: Material }) {
  const deleteMaterial = useDeleteMaterial();
  const [openType, setOpenType] = useState<(typeof TRANSACTION_MENU)[number]["type"] | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const deleteImpact = useMaterialDeleteImpactQuery(material.id, { enabled: deleteOpen });
  const queryClient = useQueryClient();
  const archive = useMutation({
    mutationFn: (archived: boolean) => materialsApi.setArchived(material.id, archived),
    onSuccess: (_result, archived) => {
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
      void queryClient.invalidateQueries({ queryKey: ["customers", "fitting-materials"] });
      toast.success(archived ? "Archived: it is out of the pickers, and stays where it is used" : "Material is back in the pickers");
    },
    onError: (error: Error) => toast.error(error.message || "Could not change it"),
  });

  return (
    <div className="flex items-center gap-1.5">
      <MaterialItemDrawer material={material} />
      <MaterialDrawingDialog material={material} />
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button type="button" size="compact" />}>
          Add Transaction
          <CaretDownIcon size={12} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-52">
          {TRANSACTION_MENU.map((item) => (
            <DropdownMenuItem key={item.type} onClick={() => setOpenType(item.type)}>
              {item.icon}
              {item.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      {TRANSACTION_MENU.map((item) => (
        <MaterialDrawer
          key={item.type}
          type={item.type}
          defaultMaterialId={material.id}
          hideTrigger
          open={openType === item.type}
          onOpenChange={(open) => setOpenType(open ? item.type : null)}
        />
      ))}

      <DropdownMenu>
        <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon-sm" aria-label="More actions" />}>
          <DotsThreeVerticalIcon size={16} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => archive.mutate(!material.archivedAt)}>
            <ArchiveIcon size={14} />
            {material.archivedAt ? "Bring back (unarchive)" : "Archive Material"}
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onClick={() => setDeleteOpen(true)}>
            <TrashIcon size={14} />
            Delete Material
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <DeleteImpactDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        entityTypeLabel="Material"
        note="Goes to the Recycle Bin. You can restore it within 30 days. A material customers use can't be deleted: archive it instead (it leaves the pickers and stays where it is used)."
        impact={deleteImpact.data}
        isLoading={deleteImpact.isLoading}
        isError={deleteImpact.isError}
        onRetry={() => void deleteImpact.refetch()}
        isConfirming={deleteMaterial.isPending}
        onConfirm={async () => {
          await deleteMaterial.mutateAsync(material.id);
          setDeleteOpen(false);
        }}
      />
    </div>
  );
}
