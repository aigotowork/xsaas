/** @aiPurpose Serve published product skill content without exposing repository files. */
import "server-only";

import { getPublicSkill } from "@xsaas/saas-server/modules/public-site/index.ts";

/** @aiPurpose Download a public skill. @aiUsage Unknown names and versions return a plain-text 404. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ skill: string }> },
): Promise<Response> {
  const { skill: name } = await params;
  const version = new URL(request.url).searchParams.get("version");
  const skill = getPublicSkill({ name, version });

  if (!skill) {
    return new Response("Skill not found.\n", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  return new Response(skill.content, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": 'attachment; filename="SKILL.md"',
      "X-Content-Type-Options": "nosniff",
    },
  });
}
