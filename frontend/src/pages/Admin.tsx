import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiGet, apiPatch } from "@/lib/api";
import type { Role, User, UsersPage } from "@/lib/types";
import { useMe } from "@/lib/useMe";

function UserRoleRow({ u, roles }: { u: User; roles: Role[] }) {
  const [role, setRole] = useState<Role>(u.role);
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: () => apiPatch<{ user_id: string; role: string }>(`/users/${u.user_id}/role`, { role }),
    onSuccess: () => {
      toast.success(`${u.name ?? u.email} is now ${role}`);
      void qc.invalidateQueries({ queryKey: ["users"] });
      void qc.invalidateQueries({ queryKey: ["me"] });
    },
    onError: () => toast.error("Could not update the role"),
  });

  return (
    <TableRow data-testid={`user-row-${u.user_id}`}>
      <TableCell>
        <p className="font-medium text-slate-900" data-testid={`user-name-${u.user_id}`}>
          {u.name ?? "—"}
        </p>
        <p className="text-xs text-slate-500" data-testid={`user-email-${u.user_id}`}>
          {u.email ?? "no email on record"}
        </p>
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          <Select value={role} onValueChange={(v: string) => setRole(v as Role)}>
            <SelectTrigger className="w-36 capitalize" data-testid={`user-role-select-${u.user_id}`}>
              <SelectValue>{(v: string) => v}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {roles.map((r) => (
                <SelectItem key={r} value={r} className="capitalize">
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            variant="outline"
            disabled={save.isPending || role === u.role}
            onClick={() => save.mutate()}
            data-testid={`user-role-save-btn-${u.user_id}`}
          >
            {save.isPending ? "Saving…" : "Save"}
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
}

export default function Admin() {
  const { data: me, isLoading: meLoading } = useMe();
  const isAdmin = me?.role === "admin";
  const usersQ = useQuery({
    queryKey: ["users"],
    queryFn: () => apiGet<UsersPage>("/users"),
    enabled: isAdmin,
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900">Access management</h1>
        <p className="text-sm text-slate-500">Promote clinical staff between Nurse, Doctor and Administrator</p>
      </div>

      {meLoading ? (
        <div className="h-64 animate-pulse rounded-lg border border-slate-200 bg-white" />
      ) : !isAdmin ? (
        <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-[#FFFBEB] p-6 text-sm text-amber-900" data-testid="admin-gate">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden />
          <div>
            <p className="font-semibold">Administrator access required</p>
            <p className="mt-1 text-amber-800">
              Ask a clinical administrator to promote your account from this page.
            </p>
          </div>
        </div>
      ) : usersQ.isError ? (
        <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500" data-testid="users-error">
          Staff directory unavailable — reconnecting…
        </p>
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white" data-testid="users-table">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50">
                <TableHead>Staff member</TableHead>
                <TableHead>Role</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(usersQ.data?.users ?? []).map((u) => (
                <UserRoleRow key={u.user_id} u={u} roles={(usersQ.data?.roles ?? []) as Role[]} />
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {isAdmin && usersQ.data && (
        <p className="text-xs text-slate-500">
          <Badge variant="outline" className="mr-1.5 border-slate-200 bg-slate-50 text-slate-500">
            {usersQ.data.users.length} staff
          </Badge>
          New sign-ups join as nurses. The designated administrator email is promoted automatically at first sign-in.
        </p>
      )}
    </div>
  );
}
