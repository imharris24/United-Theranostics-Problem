import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";

export function useAdminUsers() {
  return useQuery({
    queryKey: ["admin-users"],
    queryFn: async () => {
      const res = await api.get("/admin/users");
      return res.data.data.users;
    },
  });
}
