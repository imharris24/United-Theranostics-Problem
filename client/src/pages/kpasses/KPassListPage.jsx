import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { api, errorMessage } from "@/api/client";
import { useToast } from "@/components/useToast";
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

  const remove = useMutation({
    mutationFn: async (kpass) => {
      await api.delete(`/kpasses/${kpassId(kpass)}`);
    },
    onSuccess: (_data, kpass) => {
      success(`"${kpass.name}" deleted.`);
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
          <table className="w-full min-w-[48rem] text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase">
                <th className="px-3 py-2">Name</th>
                <th className="px-3 py-2">Total duration</th>
                <th className="px-3 py-2">Steps</th>
                <th className="px-3 py-2">Pathway</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {kpasses.map((kpass) => {
                const id = kpassId(kpass);
                return (
                  <tr key={id} className="border-b last:border-b-0">
                    <td className="px-3 py-2 font-medium">{kpass.name}</td>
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
                      <div className="flex justify-end gap-1.5">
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
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => setTarget(kpass)}
                        >
                          <Trash2 /> Delete
                        </Button>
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
        title="Delete KPass?"
        description={`"${target?.name}" will be deleted permanently. Existing schedules keep their saved steps and are not affected.`}
        confirmLabel="Delete"
        destructive
        pending={remove.isPending}
        onCancel={() => setTarget(null)}
        onConfirm={() => remove.mutate(target)}
      />
    </div>
  );
}
