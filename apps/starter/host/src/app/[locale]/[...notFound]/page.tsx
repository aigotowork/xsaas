/** @aiPurpose Send unmatched localized URLs through the shared HTTP 404 recovery page. */
import { notFound } from "next/navigation";

export default function UnknownPage() {
  notFound();
}
