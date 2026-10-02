import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/states";

export function Placeholder({ title, phase, description }) {
  return (
    <div>
      <PageHeader title={title} />
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>Arrives in Phase {phase}</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            {description ??
              "This page is part of a later phase of the build plan."}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
