/** Combine domain declarations without maintaining a second operation registry. */
export function mergeContractDomains<Domains extends Record<string, { contract: object; enabled?: boolean }>>(domains: Domains): MergedContract<Domains[keyof Domains]["contract"]> {
  const entries = Object.values(domains)
    .filter(({ enabled }) => enabled !== false)
    .flatMap(({ contract }) => Object.entries(contract));
  if (new Set(entries.map(([key]) => key)).size !== entries.length) {
    throw new Error("Contract domains must have distinct operation keys.");
  }
  return Object.fromEntries(entries) as MergedContract<Domains[keyof Domains]["contract"]>;
}

type MergedContract<Contract> = (Contract extends unknown ? (contract: Contract) => void : never) extends (contract: infer Merged) => void ? Merged : never;
