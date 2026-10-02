import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ChevronDown,
  ChevronUp,
  CornerDownLeft,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { api, errorMessage } from "@/api/client";
import { useToast } from "@/components/useToast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ErrorState, LoadingState, PageHeader } from "@/components/states";
import {
  DURATION_OPTIONS,
  RESOURCE_TYPE_OPTIONS,
  STEP_TYPE_OPTIONS,
  formatMinutes,
  kpassId,
  slotLabels,
  toStepPayload,
  totalMinutes,
} from "@/lib/kpass";

const stepSchema = z
  .object({
    type: z.enum(["SERVICE", "GAP"]),
    resourceType: z.enum(["DOCTOR", "NMT", "SCAN"]).nullable().optional(),
    durationMinutes: z
      .number({ invalid_type_error: "Duration is required" })
      .int("Duration must be a whole number of minutes")
      .positive("Duration must be positive")
      .refine(
        (value) => value % 15 === 0,
        "Duration must be a multiple of 15 minutes"
      ),
    requiresPatient: z.boolean().optional(),
  })
  .superRefine((step, ctx) => {
    if (step.type === "SERVICE" && !step.resourceType) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["resourceType"],
        message: "Select a resource for this service step",
      });
    }
  });

const kpassSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(200, "Name must be 200 characters or fewer"),
  description: z
    .string()
    .max(2000, "Description must be 2000 characters or fewer"),
  steps: z
    .array(stepSchema)
    .min(1, "Add at least one step")
    .max(50, "A KPass may contain at most 50 steps"),
});

const NEW_DEFAULT_VALUES = {
  name: "",
  description: "",
  steps: [
    {
      type: "SERVICE",
      resourceType: "DOCTOR",
      durationMinutes: 30,
      requiresPatient: true,
    },
  ],
};

function toDefaultValues(kpass) {
  if (!kpass) return NEW_DEFAULT_VALUES;
  return {
    name: kpass.name,
    description: kpass.description ?? "",
    steps: (kpass.steps ?? []).map((step) => ({
      type: step.type,
      resourceType: step.resourceType ?? null,
      durationMinutes: step.durationMinutes,
      requiresPatient: step.requiresPatient ?? step.type === "SERVICE",
    })),
  };
}

function KPassForm({ kpass }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { success } = useToast();

  const form = useForm({
    resolver: zodResolver(kpassSchema),
    defaultValues: toDefaultValues(kpass),
  });

  const { fields, append, remove, swap } = useFieldArray({
    control: form.control,
    name: "steps",
  });

  const errors = form.formState.errors;
  const watchedSteps = useWatch({ control: form.control, name: "steps" });
  const total = totalMinutes(watchedSteps);
  const labels = slotLabels(watchedSteps);

  const save = useMutation({
    mutationFn: async (values) => {
      const payload = {
        name: values.name.trim(),
        description: values.description ?? "",
        steps: values.steps.map(toStepPayload),
      };
      const res = kpass
        ? await api.patch(`/kpasses/${kpassId(kpass)}`, payload)
        : await api.post("/kpasses", payload);
      return res.data.data.kpass;
    },
    onSuccess: () => {
      success(kpass ? "KPass updated." : "KPass created.");
      queryClient.invalidateQueries({ queryKey: ["kpasses"] });
      navigate("/admin/kpasses");
    },
    onError: (err) => {
      if (err.code === "VALIDATION_ERROR" && err.serverMessage) {
        const match = /^([\w.]+):\s*(.+)$/.exec(err.serverMessage);
        if (match) {
          form.setError(match[1], { type: "server", message: match[2] });
          return;
        }
      }
      form.setError("root.server", { message: errorMessage(err) });
    },
  });

  function handleTypeChange(index, value) {
    form.setValue(`steps.${index}.type`, value, { shouldDirty: true });
    form.setValue(`steps.${index}.requiresPatient`, value === "SERVICE", {
      shouldDirty: true,
    });
    if (value === "GAP") {
      form.setValue(`steps.${index}.resourceType`, null, { shouldDirty: true });
    }
    form.clearErrors(`steps.${index}.resourceType`);
  }

  function handleDurationChange(index, value) {
    form.setValue(`steps.${index}.durationMinutes`, Number(value), {
      shouldDirty: true,
    });
    form.clearErrors(`steps.${index}.durationMinutes`);
  }

  function addStep() {
    append({
      type: "SERVICE",
      resourceType: "DOCTOR",
      durationMinutes: 30,
      requiresPatient: true,
    });
  }

  return (
    <form
      onSubmit={form.handleSubmit((values) => save.mutate(values))}
      noValidate
    >
      <PageHeader
        title={kpass ? "Edit KPass" : "New KPass"}
        description={
          kpass
            ? "Changes apply to future scheduling only; existing schedules keep their snapshot."
            : "Define the pathway steps. The scheduler expands each step into 15-minute slots."
        }
        actions={
          <>
            <Button
              variant="outline"
              type="button"
              onClick={() => navigate("/admin/kpasses")}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? (
                <Loader2 className="animate-spin" />
              ) : (
                <CornerDownLeft />
              )}
              {kpass ? "Save changes" : "Save KPass"}
            </Button>
          </>
        }
      />

      {errors.root?.server ? (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
        >
          {errors.root.server.message}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-4">
          <div className="rounded-xl border bg-card p-4">
            <div className="grid gap-3">
              <div>
                <label
                  htmlFor="kpass-name"
                  className="mb-1 block text-sm font-medium"
                >
                  KPass name
                </label>
                <Input
                  id="kpass-name"
                  placeholder="Standard Treatment"
                  aria-invalid={Boolean(errors.name)}
                  {...form.register("name")}
                />
                {errors.name ? (
                  <p role="alert" className="mt-1 text-xs text-destructive">
                    {errors.name.message}
                  </p>
                ) : null}
              </div>
              <div>
                <label
                  htmlFor="kpass-description"
                  className="mb-1 block text-sm font-medium"
                >
                  Description{" "}
                  <span className="font-normal text-muted-foreground">
                    (optional)
                  </span>
                </label>
                <Textarea
                  id="kpass-description"
                  rows={2}
                  placeholder="What this pathway is for..."
                  aria-invalid={Boolean(errors.description)}
                  {...form.register("description")}
                />
                {errors.description ? (
                  <p role="alert" className="mt-1 text-xs text-destructive">
                    {errors.description.message}
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="rounded-xl border bg-card">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold">Steps</h2>
                <Badge variant="secondary">{fields.length}</Badge>
              </div>
              <Button
                variant="outline"
                size="sm"
                type="button"
                onClick={addStep}
                disabled={fields.length >= 50}
              >
                <Plus /> Add step
              </Button>
            </div>

            {(errors.steps?.message ?? errors.steps?.root?.message) ? (
              <p
                role="alert"
                className="border-b px-4 py-2 text-xs text-destructive"
              >
                {errors.steps?.message ?? errors.steps?.root?.message}
              </p>
            ) : null}

            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    <th className="w-10 px-3 py-2">#</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">Resource</th>
                    <th className="px-3 py-2">Duration</th>
                    <th className="px-3 py-2 text-right">Order</th>
                  </tr>
                </thead>
                <tbody>
                  {fields.map((field, index) => {
                    const step = watchedSteps?.[index] ?? {};
                    const rowErrors = errors.steps?.[index];
                    return (
                      <tr key={field.id} className="border-b align-top last:border-b-0">
                        <td className="px-3 py-2 font-mono text-muted-foreground">
                          {index + 1}
                        </td>
                        <td className="px-3 py-2">
                          <Select
                            aria-label={`Step ${index + 1} type`}
                            value={step.type ?? "SERVICE"}
                            onChange={(event) =>
                              handleTypeChange(index, event.target.value)
                            }
                          >
                            {STEP_TYPE_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </Select>
                          {rowErrors?.type ? (
                            <p
                              role="alert"
                              className="mt-1 text-xs text-destructive"
                            >
                              {rowErrors.type.message}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-3 py-2">
                          <Select
                            aria-label={`Step ${index + 1} resource`}
                            disabled={step.type === "GAP"}
                            value={
                              step.type === "GAP"
                                ? ""
                                : (step.resourceType ?? "")
                            }
                            onChange={(event) => {
                              form.setValue(
                                `steps.${index}.resourceType`,
                                event.target.value || null,
                                { shouldDirty: true }
                              );
                              form.clearErrors(
                                `steps.${index}.resourceType`
                              );
                            }}
                          >
                            <option value="">
                              {step.type === "GAP"
                                ? "—"
                                : "Select resource…"}
                            </option>
                            {RESOURCE_TYPE_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </Select>
                          {rowErrors?.resourceType ? (
                            <p
                              role="alert"
                              className="mt-1 text-xs text-destructive"
                            >
                              {rowErrors.resourceType.message}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-3 py-2">
                          <Select
                            aria-label={`Step ${index + 1} duration`}
                            value={String(step.durationMinutes ?? 30)}
                            onChange={(event) =>
                              handleDurationChange(index, event.target.value)
                            }
                          >
                            {DURATION_OPTIONS.map((minutes) => (
                              <option key={minutes} value={minutes}>
                                {minutes} min
                              </option>
                            ))}
                          </Select>
                          {rowErrors?.durationMinutes ? (
                            <p
                              role="alert"
                              className="mt-1 text-xs text-destructive"
                            >
                              {rowErrors.durationMinutes.message}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="outline"
                              size="icon-sm"
                              type="button"
                              aria-label={`Move step ${index + 1} up`}
                              disabled={index === 0}
                              onClick={() => swap(index, index - 1)}
                            >
                              <ChevronUp />
                            </Button>
                            <Button
                              variant="outline"
                              size="icon-sm"
                              type="button"
                              aria-label={`Move step ${index + 1} down`}
                              disabled={index === fields.length - 1}
                              onClick={() => swap(index, index + 1)}
                            >
                              <ChevronDown />
                            </Button>
                            <Button
                              variant="destructive"
                              size="icon-sm"
                              type="button"
                              aria-label={`Delete step ${index + 1}`}
                              onClick={() => remove(index)}
                            >
                              <Trash2 />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {fields.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-6 text-center text-sm text-muted-foreground"
                      >
                        No steps yet. Add the first step to define the pathway.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border bg-card p-4">
            <h2 className="text-sm font-semibold">Total duration</h2>
            <p className="mt-2 font-heading text-2xl font-semibold tracking-tight">
              {formatMinutes(total)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {fields.length} step{fields.length === 1 ? "" : "s"} ·{" "}
              {labels.length} × 15-min slot{labels.length === 1 ? "" : "s"}
            </p>
          </div>

          <div className="rounded-xl border bg-card p-4">
            <h2 className="text-sm font-semibold">Scheduler preview</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              The KPass as expanded into normalized 15-minute slots.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {labels.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Add a step to preview slots.
                </p>
              ) : (
                labels.map((label, index) => (
                  <span
                    key={`${label}-${index}`}
                    className={
                      label === "Gap"
                        ? "rounded-md border border-dashed px-1.5 py-0.5 font-mono text-xs text-muted-foreground"
                        : "rounded-md border bg-muted px-1.5 py-0.5 font-mono text-xs"
                    }
                  >
                    {label}
                  </span>
                ))
              )}
            </div>
            {labels.length > 0 ? (
              <p className="mt-3 border-t pt-2 text-xs text-muted-foreground">
                {labels.length} slots × 15 minutes = {total} minutes
              </p>
            ) : null}
          </div>

          <div className="rounded-xl border bg-card p-4 text-xs text-muted-foreground">
            <p>
              Service steps automatically require the patient and the assigned
              resource. Gap steps require neither. All durations must be
              multiples of 15 minutes.
            </p>
          </div>
        </div>
      </div>
    </form>
  );
}

export function KPassEditorPage() {
  const { id } = useParams();

  const query = useQuery({
    queryKey: ["kpass", id],
    enabled: Boolean(id),
    queryFn: async () => {
      const res = await api.get(`/kpasses/${id}`);
      return res.data.data.kpass;
    },
  });

  if (id) {
    if (query.isLoading) return <LoadingState label="Loading KPass..." />;
    if (query.isError) {
      return (
        <ErrorState
          message={errorMessage(query.error)}
          onRetry={() => query.refetch()}
        />
      );
    }
    if (!query.data) return <LoadingState label="Loading KPass..." />;
  }

  return (
    <div>
      <KPassForm key={id ?? "new"} kpass={id ? query.data : null} />
    </div>
  );
}
