import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, RotateCcw, PowerOff } from "lucide-react";
import { api, errorMessage } from "@/api/client";
import { useToast } from "@/components/useToast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
} from "@/components/states";
import {
  formatMinutes,
  kpassId,
  stepFlow,
  totalMinutes,
} from "@/lib/kpass";

export function KPassListPage() {
  const queryClient = useQueryClient();
  const { success, error: showError } = useToast();
  const [target, setTarget] = useState(null);

  const query = useQuery({
    queryKey: ["kpasses"],
    queryFn: async () => {
      const res = await api.get("/kpasses");
      return res.data.data.kpasses;
    },
  });

  const toggle = useMutation({
    mutationFn: async ({ kpass, mode }) => {
      const id = kpassId(kpass);
      if (mode === "deactivate") {
        await api.delete(`/kpasses/${id}`);
      } else {
        await api.patch(`/kpasses/${id}`, { isActive: true });
      }
    },
    onSuccess: (_data, variables) => {
      success(
        variables.mode === "deactivate"
          ? `"${variables.kpass.name}" deactivated.`
          : `"${variables.kpass.name}" reactivated.`
      );
      setTarget(null);
      queryClient.invalidateQueries({ queryKey: ["kpasses"] });
    },
    onError: (err) => showError(err),
  });

  if (query.isLoading) return <LoadingState label="Loading KPasses..." />;
  if (query.isError) {
    return (
      <ErrorState
        message={errorMessage(query.error)}
        onRetry={() => query.refetch()}
      />
    );
  }

  const kpasses = query.data ?? [];

  return (
    <div>
      <PageHeader
        title="KPasses"
        description="Treatment pathways the scheduler expands into 15-minute slots."
        actions={
          <Button asChild>
            <Link to="/admin/kpasses/new">
              <Plus /> New KPass
            </Link>
          </Button>
        }
      />

      {kpasses.length === 0 ? (
        <EmptyState
          title="No KPasses yet"
          description="Create your first pathway to start scheduling treatments."
          action={
            <Button asChild>
              <Link to="/admin/kpasses/new">
                <Plus /> New KPass
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[54rem] text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase">
                <th className="px-3 py-2">Name</th>
                <th className="px-3 py-2">Total duration</th>
                <th className="px-3 py-2">Steps</th>
                <th className="px-3 py-2">Pathway</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {kpasses.map((kpass) => {
                const id = kpassId(kpass);
                return (
                  <tr key={id} className="border-b last:border-b-0">
                    <td className="px-3 py-2 font-medium">
                      <div className="flex items-center gap-2">
                        {kpass.name}
                        {kpass.description ? (
                          <span
                            className="max-w-40 truncate text-xs font-normal text-muted-foreground"
                            title={kpass.description}
                          >
                            {kpass.description}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {formatMinutes(totalMinutes(kpass.steps))}
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {kpass.steps?.length ?? 0}
                    </td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">
                      <span className="font-mono">
                        {stepFlow(kpass.steps) || "—"}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <Badge
                        variant={kpass.isActive ? "default" : "secondary"}
                      >
                        {kpass.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1.5">
                        {kpass.isActive ? (
                          <Button
                            variant="outline"
                            size="icon-sm"
                            aria-label={`Edit ${kpass.name}`}
                            asChild
                          >
                            <Link to={`/admin/kpasses/${id}`}>
                              <Pencil />
                            </Link>
                          </Button>
                        ) : null}
                        {kpass.isActive ? (
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() =>
                              setTarget({ kpass, mode: "deactivate" })
                            }
                          >
                            <PowerOff /> Deactivate
                          </Button>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setTarget({ kpass, mode: "reactivate" })}
                          >
                            <RotateCcw /> Reactivate
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(target)}
        title={
          target?.mode === "deactivate"
            ? "Deactivate KPass?"
            : "Reactivate KPass?"
        }
        description={
          target?.mode === "deactivate"
            ? `"${target?.kpass?.name}" will be hidden from scheduling. Existing schedules are not affected.`
            : `"${target?.kpass?.name}" will become available for scheduling again.`
        }
        confirmLabel={
          target?.mode === "deactivate" ? "Deactivate" : "Reactivate"
        }
        destructive={target?.mode === "deactivate"}
        pending={toggle.isPending}
        onCancel={() => setTarget(null)}
        onConfirm={() => toggle.mutate(target)}
      />
    </div>
  );
}
