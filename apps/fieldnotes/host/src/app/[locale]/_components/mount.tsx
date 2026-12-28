"use client";

import dynamic from "next/dynamic";

export const FieldnotesProductMount = dynamic(() => import("@xsaas/app/client/src/app.tsx").then((module) => module.FieldnotesClientApp), { ssr: false });
export const FieldnotesAdminMount = dynamic(() => import("@xsaas/app/admin/src/app.tsx").then((module) => module.FieldnotesAdminApp), { ssr: false });
