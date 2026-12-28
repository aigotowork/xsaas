import type { ReactNode } from "react";

/** @aiPurpose Arrange the local setup journey, working area and contextual preparation. */
export function WizardLayout({
  header,
  navigation,
  context,
  children,
}: {
  header: ReactNode;
  navigation: ReactNode;
  context: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <header className="app-header">{header}</header>
      <section className="workspace">
        <aside className="journey">{navigation}</aside>
        <main className="main-workspace">{children}</main>
        <aside className="context">{context}</aside>
      </section>
    </>
  );
}
