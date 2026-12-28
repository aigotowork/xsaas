"use client";
import { clientCommonMessages, clientDocsNavigationMessages, clientDocsSearchMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { useEffect, useMemo, useRef, useState } from "react";
import { SearchIcon } from "@xsaas/ui/assets/families/icons/actions.ts";
import { useRouter } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { useHotkeys } from "react-hotkeys-hook";
import { useAction } from "next-safe-action/hooks";
import { useDebounceValue } from "usehooks-ts";

import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { DialogTitle } from "@xsaas/ui/components/overlays/dialog.tsx";
import { CommandDialog, CommandInput, CommandItem, CommandList } from "@xsaas/ui/components/overlays/command.tsx";
import { cn } from "@xsaas/ui/lib/utils.ts";
import { searchDocsAction } from "@xsaas/app/generated/actions/content.ts";
import { toast } from "sonner";
import { createHighlightMatcher, type HighlightMatcher, MIN_QUERY_LENGTH, splitHighlightedText } from "./docs-search-highlighting";

const SEARCH_DEBOUNCE_MS = 300;

interface DocsSearchProps {
  className?: string;
  registerHotkeys?: boolean;
}

interface DocsSearchResult {
  entryId: string;
  title: string;
  slug: string;
  seoDescription: string | null;
  resolvedPath: string;
  snippet: string;
}

interface HighlightedTextProps {
  text: string;
  matcher: HighlightMatcher;
  className?: string;
}

export function DocsSearch({
  className,
  registerHotkeys = false,
}: DocsSearchProps) {
  const t = useMessages(clientDocsSearchMessages);
  const tCommon = useMessages(clientCommonMessages);
  const tNav = useMessages(clientDocsNavigationMessages);
  const locale = useLocale();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<DocsSearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [debouncedQuery] = useDebounceValue(query, SEARCH_DEBOUNCE_MS);
  const highlightMatcher = useMemo(() => createHighlightMatcher(query), [query]);
  const searchRequestIdRef = useRef(0);
  const { executeAsync: executeDocsSearch } = useAction(searchDocsAction);

  useHotkeys(
    "meta+k, ctrl+k",
    (event) => {
      event.preventDefault();
      setIsOpen((current) => !current);
    },
    {
      enabled: registerHotkeys,
      enableOnContentEditable: false,
      enableOnFormTags: false,
    }
  );

  useEffect(() => {
    if (!isOpen) {
      setQuery("");
      setResults([]);
      setIsLoading(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const trimmedQuery = debouncedQuery.trim();
    if (trimmedQuery.length < MIN_QUERY_LENGTH) {
      setResults([]);
      setIsLoading(false);
      return;
    }

    const requestId = searchRequestIdRef.current + 1;
    searchRequestIdRef.current = requestId;

    setIsLoading(true);

    void (async () => {
      try {
        const response = await executeDocsSearch({
          q: trimmedQuery,
          locale,
        });

        if (searchRequestIdRef.current !== requestId) {
          return;
        }

        if (response?.serverError) {
          toast.error(response.serverError.message);
          setResults([]);
          return;
        }

        if (!response?.data) {
          setResults([]);
          return;
        }

        setResults(response.data.results);
      } catch {
        if (searchRequestIdRef.current === requestId) {
          setResults([]);
        }
      } finally {
        if (searchRequestIdRef.current === requestId) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      searchRequestIdRef.current += 1;
    };
  }, [debouncedQuery, executeDocsSearch, isOpen, locale]);

  function navigateToResult(path: string) {
    setIsOpen(false);
    router.push(path);
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className={cn(
          "w-full justify-between gap-3 text-muted-foreground sm:w-auto sm:min-w-64",
          className
        )}
        onClick={() => setIsOpen(true)}
      >
        <span className="flex items-center gap-2">
          <SearchIcon className="size-4" />
          {tNav.searchButton()}
        </span>
        {registerHotkeys ? (
          <kbd className="hidden rounded border bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground sm:inline-flex">
            ⌘K
          </kbd>
        ) : null}
      </Button>

      <CommandDialog closeLabel={tCommon.close()} open={isOpen} onOpenChange={setIsOpen}>
        <DialogTitle className="sr-only">{tNav.searchButton()}</DialogTitle>
        <CommandInput
          aria-label={t.placeholder()}
          placeholder={t.placeholder()}
          value={query}
          onValueChange={setQuery}
        />
        <div role="status" aria-live="polite" aria-atomic="true" className="py-6 text-center text-sm empty:py-0">
          {results.length === 0 ? (
            isLoading
              ? t.searching()
              : query.trim().length < MIN_QUERY_LENGTH
                ? t.minChars( { count: MIN_QUERY_LENGTH })
                : t.noResults()
          ) : null}
        </div>
        <CommandList aria-label={tNav.searchButton()}>
          {results.map((result) => (
            <CommandItem
              key={result.entryId}
              value={`${result.title} ${result.snippet} ${result.resolvedPath}`}
              onSelect={() => navigateToResult(result.resolvedPath)}
              className="rounded-none py-3"
            >
              <div className="min-w-0 space-y-1 px-3 py-1">
                <div className="flex items-baseline gap-3">
                  <p className="min-w-0 flex-1 truncate font-medium text-foreground">
                    <HighlightedText
                      text={result.title}
                      matcher={highlightMatcher}
                    />
                  </p>
                  <p className="min-w-0 max-w-[45%] shrink truncate font-mono text-[11px] tracking-normal text-muted-foreground">
                    <HighlightedText
                      text={result.resolvedPath}
                      matcher={highlightMatcher}
                    />
                  </p>
                </div>
                <p className="line-clamp-2 text-xs text-muted-foreground">
                  <HighlightedText
                    text={result.snippet}
                    matcher={highlightMatcher}
                  />
                </p>
              </div>
            </CommandItem>
          ))}
        </CommandList>
      </CommandDialog>
    </>
  );
}

function HighlightedText({ text, matcher, className }: HighlightedTextProps) {
  if (!matcher.pattern) {
    return <span className={className}>{text}</span>;
  }

  const parts = splitHighlightedText({ text, matcher });

  return (
    <span className={className}>
      {parts.map((part, index) =>
        part.highlighted ? (
          <span
            key={`${part.text}-${index}`}
            className="font-semibold text-foreground"
          >
            {part.text}
          </span>
        ) : (
          <span key={`${part.text}-${index}`}>{part.text}</span>
        )
      )}
    </span>
  );
}
