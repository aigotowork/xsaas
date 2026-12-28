import { type SemanticIcon } from "@xsaas/ui/assets/vectors/index.tsx";

import { Card, CardDescription, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";

/** @aiPurpose Present a localized empty result with its optional next action.
 * @aiUsage Supply the subject icon, title and useful supporting copy after a successful empty read. */
export function EmptyStateCard({
  icon: Icon,
  title,
  description,
}: {
  icon: SemanticIcon;
  title: string;
  description: string;
}) {
  return (
    <Card className="border-dashed">
      <CardHeader className="items-center text-center">
        <Icon className="h-6 w-6 text-muted-foreground" />
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
    </Card>
  );
}
