import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api-client";

export type AiScanConfidence = "high" | "medium" | "low";

export type AiUsage = {
  range: { from: string; to: string };
  totals: { scans: number; failed: number; careful: number; inputTokens: number; outputTokens: number; costUsd: number };
  byUser: Array<{ userId: string | null; name: string; role: string | null; scans: number; failed: number; costUsd: number; lastScanAt: string }>;
  daily: Array<{ day: string; scans: number; costUsd: number }>;
  recent: Array<{
    id: string;
    createdAt: string;
    status: "success" | "failed";
    models: string;
    costUsd: number;
    result: {
      meterNo?: string;
      reading?: string;
      meterType?: string;
      regulatorNo?: string;
      confidence?: { meterNo: AiScanConfidence; reading: AiScanConfidence };
      duplicate?: boolean;
    } | null;
    error: string | null;
    userName: string | null;
    customerId: string | null;
    customerName: string | null;
    trBpNumber: string | null;
  }>;
  credit: { balanceUsd: number; asOf: string; updatedAt: string | null; usedSinceUsd: number; remainingUsd: number } | null;
};

export const AI_USAGE_KEY = ["system", "ai-usage"] as const;

export function useAiUsage(days: number, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: [...AI_USAGE_KEY, days],
    queryFn: () => {
      const from = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
      return apiRequest<AiUsage>(`/system/ai-usage?from=${encodeURIComponent(from)}`);
    },
    enabled: options.enabled ?? true,
  });
}

export function useSaveAiCredit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { balanceUsd: number; asOf: string }) =>
      apiRequest("/system/ai-credit", { method: "PUT", body: JSON.stringify(body) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: AI_USAGE_KEY }),
  });
}

/** Rough rupees per dollar, only for a quick feel (not a billing figure). */
export const USD_TO_INR = 87;

export function formatUsd(value: number) {
  return `$${value > 0 && value < 1 ? value.toFixed(3) : value.toFixed(2)}`;
}

export function formatInr(usd: number) {
  return `≈ ₹${Math.round(usd * USD_TO_INR).toLocaleString("en-IN")}`;
}
