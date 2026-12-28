/** @aiPurpose Arrange promotion participation beside its original reward history on small and wide screens. */
import type { ReactNode } from "react";

/** @aiPurpose Compose named customer regions without moving domain reads into layout. @aiUsage Participation occupies three columns when space permits; history remains full width. */
export function PromotionLayout({ header, referrals, onboarding, participation, children }: {
  header: ReactNode;
  referrals: ReactNode;
  onboarding: ReactNode;
  participation: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="container mx-auto flex flex-col gap-6 px-5 py-8">
      {header}
      <div className="grid min-w-0 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {referrals}
        {onboarding}
        <div className="flex min-w-0 flex-col gap-4 md:col-span-2 xl:col-span-1">{participation}</div>
      </div>
      {children}
    </div>
  );
}
