import { Ban, Check, CheckCircle2, Circle, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";

const STATUS_STYLES = {
  AVAILABLE: {
    label: "Available",
    icon: Circle,
    className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  },
  REQUESTED: {
    label: "Requested",
    icon: Clock,
    className: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  },
  CONFIRMED: {
    label: "Confirmed",
    icon: Check,
    className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  },
  CANCELLED: {
    label: "Cancelled",
    icon: Ban,
    className: "bg-muted text-muted-foreground",
  },
  COMPLETED: {
    label: "Completed",
    icon: CheckCircle2,
    className: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  },
};

export function ScheduleStatusBadge({ status }) {
  const style = STATUS_STYLES[status];
  if (!style) {
    return <Badge variant="outline">{status ?? "Unknown"}</Badge>;
  }
  const Icon = style.icon;
  return (
    <Badge variant="outline" className={style.className}>
      <Icon /> {style.label}
    </Badge>
  );
}
