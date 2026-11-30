import { Card, CardHeader, CardBody } from "./Card";
import { Skeleton } from "./Skeleton";
import { EmptyState } from "./Feedback";
import { cn } from "@/lib/cn";

export function ChartCard({
  title,
  subtitle,
  action,
  loading = false,
  isEmpty = false,
  emptyTitle = "No data",
  emptyDescription,
  className,
  bodyClassName,
  children,
}) {
  return (
    <Card className={cn("flex flex-col", className)}>
      <CardHeader title={title} subtitle={subtitle} action={action} />
      <CardBody className={cn("flex-1", bodyClassName)}>
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-3.5 w-52" />
          </div>
        ) : isEmpty ? (
          <EmptyState title={emptyTitle} description={emptyDescription} />
        ) : (
          children
        )}
      </CardBody>
    </Card>
  );
}