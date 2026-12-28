"use client";

import type { ReactNode } from "react";

import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";

interface AuthStatusCardProps {
  title: string;
  description: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  children?: ReactNode;
  headerContent?: ReactNode;
  headerClassName?: string;
  contentClassName?: string;
}

/** @aiPurpose Present an authentication result with caller-owned recovery actions.
 * @aiUsage Supply localized status copy and meaningful action content from the auth feature. */
export function AuthStatusCard({
  title,
  description,
  actionLabel,
  onAction,
  children,
  headerContent,
  headerClassName,
  contentClassName,
}: AuthStatusCardProps) {
  return (
    <div className="container mx-auto px-4 flex items-center justify-center min-h-screen">
      <Card className="w-full max-w-md">
        <CardHeader className={headerClassName}>
          {headerContent}
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        {(children || actionLabel) && (
          <CardContent className={contentClassName}>
            {children}
            {actionLabel && onAction && (
              <Button
                variant="outline"
                className="w-full"
                onClick={onAction}
              >
                {actionLabel}
              </Button>
            )}
          </CardContent>
        )}
      </Card>
    </div>
  );
}
