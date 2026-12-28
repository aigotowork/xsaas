export function isIsolatedSandboxProjectRoot(input: { projectRoot: string; sourceRoot: string }): Promise<boolean>;
export function isSandboxPathInside(input: { parent: string; child: string }): boolean;
