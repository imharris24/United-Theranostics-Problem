import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";

export function useSchedules({ date, status } = {}) {
  const normalizedDate = date || null;
  const normalizedStatus = status || null;

  return useQuery({
    queryKey: ["schedules", { date: normalizedDate, status: normalizedStatus }],
    queryFn: async () => {
      const params = {};
      if (normalizedDate) params.date = normalizedDate;
      if (normalizedStatus) params.status = normalizedStatus;
      const res = await api.get("/schedules", { params });
      return res.data.data.schedules;
    },
  });
}
