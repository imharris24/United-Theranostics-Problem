import { useState } from "react";
import { businessToday, isValidDateString } from "@/lib/dates";
import { AvailabilityGrid } from "@/components/AvailabilityGrid";
import { PageHeader } from "@/components/states";
import { useSettings } from "@/hooks/useSettings";

export function AvailabilityPage() {
  const [date, setDate] = useState(null);
  const settingsQuery = useSettings();
  const timezone = settingsQuery.data?.timezone ?? "Asia/Karachi";
  const effectiveDate = date ?? businessToday(timezone);

  return (
    <div>
      <PageHeader
        title="My availability"
        description="Mark each 15-minute slot as available or unavailable. Click a slot to toggle, or drag across slots to change many at once."
      />
      {isValidDateString(effectiveDate) ? (
        <AvailabilityGrid date={effectiveDate} onDateChange={setDate} />
      ) : null}
    </div>
  );
}
