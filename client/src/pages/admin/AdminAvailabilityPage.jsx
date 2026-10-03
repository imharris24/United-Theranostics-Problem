import { useState } from "react";
import { Mail } from "lucide-react";
import { AvailabilityGrid } from "@/components/AvailabilityGrid";
import { Skeleton } from "@/components/states";
import { PageHeader } from "@/components/states";
import { Select } from "@/components/ui/select";
import { useAdminUsers } from "@/hooks/useAdminUsers";
import { useSettings } from "@/hooks/useSettings";
import { businessToday } from "@/lib/dates";
import { ROLE_LABELS } from "@/lib/roles";

export function AdminAvailabilityPage() {
  const usersQuery = useAdminUsers();
  const settingsQuery = useSettings();
  const [userId, setUserId] = useState("");
  const [date, setDate] = useState(null);

  const users = (usersQuery.data ?? []).filter(
    (user) => user.role !== "admin"
  );
  const effectiveUserId = userId || users[0]?.id || "";
  const effectiveDate = date ?? businessToday(settingsQuery.data?.timezone);
  const selectedUser = users.find((user) => user.id === effectiveUserId);

  if (usersQuery.isLoading || settingsQuery.isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Availability overview"
        description="View and edit any user's date-specific availability with the same grid they use."
      />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="min-w-64">
          <label
            htmlFor="availability-user"
            className="mb-1 block text-xs font-medium text-muted-foreground"
          >
            User
          </label>
          <Select
            id="availability-user"
            value={effectiveUserId}
            onChange={(event) => setUserId(event.target.value)}
          >
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name} · {ROLE_LABELS[user.role] ?? user.role}
              </option>
            ))}
          </Select>
        </div>
        {selectedUser ? (
          <p className="flex items-center gap-1.5 pb-1.5 text-sm text-muted-foreground">
            <Mail className="size-4" />
            {selectedUser.email}
          </p>
        ) : null}
      </div>

      {effectiveUserId ? (
        <AvailabilityGrid
          date={effectiveDate}
          onDateChange={setDate}
          userId={effectiveUserId}
          canEdit
        />
      ) : (
        <p className="text-sm text-muted-foreground">No users available.</p>
      )}
    </div>
  );
}
