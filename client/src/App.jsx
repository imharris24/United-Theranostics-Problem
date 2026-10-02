import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "@/auth/useAuth";
import { AppLayout } from "@/components/AppLayout";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { FullPageSpinner } from "@/components/states";
import { LoginPage } from "@/pages/LoginPage";
import { Placeholder } from "@/pages/Placeholder";

function HomeRedirect() {
  const { user, loading } = useAuth();

  if (loading) return <FullPageSpinner />;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={`/${user.role}`} replace />;
}

function NotFoundPage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-2">
      <p className="text-lg font-medium">Page not found</p>
      <a href="/" className="text-sm text-muted-foreground underline">
        Go to your dashboard
      </a>
    </div>
  );
}

function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<HomeRedirect />} />

      <Route
        path="/admin"
        element={
          <ProtectedRoute roles={["admin"]}>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route
          path="dashboard"
          element={
            <Placeholder
              title="Admin dashboard"
              phase={13}
              description="Active KPasses, today's schedules, upcoming appointments and conflicts."
            />
          }
        />
        <Route
          path="kpasses"
          element={
            <Placeholder
              title="KPasses"
              phase={12}
              description="The KPass list with create, edit and deactivate actions."
            />
          }
        />
        <Route
          path="kpasses/new"
          element={
            <Placeholder
              title="New KPass"
              phase={12}
              description="The visual KPass builder."
            />
          }
        />
        <Route
          path="kpasses/:id"
          element={
            <Placeholder
              title="Edit KPass"
              phase={12}
              description="The visual KPass builder."
            />
          }
        />
        <Route
          path="availability"
          element={
            <Placeholder
              title="User availability"
              phase={15}
              description="View and edit any user's availability."
            />
          }
        />
        <Route
          path="schedules"
          element={
            <Placeholder
              title="All schedules"
              phase={15}
              description="Filterable table of every schedule."
            />
          }
        />
        <Route
          path="schedules/:id"
          element={
            <Placeholder
              title="Schedule detail"
              phase={15}
              description="The full step timeline for one schedule."
            />
          }
        />
        <Route
          path="diagnostics"
          element={
            <Placeholder
              title="Scheduling diagnostics"
              phase={15}
              description="Run a search and inspect rejected candidates."
            />
          }
        />
        <Route
          path="audit"
          element={
            <Placeholder
              title="Audit log"
              phase={15}
              description="Recent actions with actor, action and time."
            />
          }
        />
        <Route
          path="settings"
          element={
            <Placeholder
              title="Settings"
              phase={15}
              description="Working hours and business timezone."
            />
          }
        />
      </Route>

      {["doctor", "nmt", "scan"].map((role) => (
        <Route
          key={role}
          path={`/${role}`}
          element={
            <ProtectedRoute roles={[role]}>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route
            path="dashboard"
            element={
              <Placeholder
                title={`${role} dashboard`}
                phase={13}
                description="Today's schedule, availability summary and upcoming assignments."
              />
            }
          />
          <Route
            path="availability"
            element={
              <Placeholder
                title="My availability"
                phase={11}
                description="Mark 15-minute slots available or unavailable."
              />
            }
          />
          <Route
            path="schedules"
            element={
              <Placeholder
                title="My schedules"
                phase={13}
                description="Schedules you participate in."
              />
            }
          />
        </Route>
      ))}

      <Route
        path="/patient"
        element={
          <ProtectedRoute roles={["patient"]}>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route
          path="dashboard"
          element={
            <Placeholder
              title="Patient dashboard"
              phase={13}
              description="Upcoming schedule, recent schedule and a shortcut to find a new one."
            />
          }
        />
        <Route
          path="availability"
          element={
            <Placeholder
              title="My availability"
              phase={11}
              description="Mark 15-minute slots available or unavailable."
            />
          }
        />
        <Route
          path="find-schedule"
          element={
            <Placeholder
              title="Find a schedule"
              phase={14}
              description="Pick a date and KPass, then choose an available slot."
            />
          }
        />
        <Route
          path="schedules"
          element={
            <Placeholder
              title="My schedules"
              phase={14}
              description="Upcoming and past schedules with status badges and cancel."
            />
          }
        />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default App;
