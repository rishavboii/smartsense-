import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import type { Me } from "@/lib/types";

// Current staff member + role — the server re-reads the role on every request.
export function useMe() {
  return useQuery({ queryKey: ["me"], queryFn: () => apiGet<Me>("/me") });
}
