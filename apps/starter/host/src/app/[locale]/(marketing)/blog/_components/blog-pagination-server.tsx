
import { clientPaginationMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getBlogCollectionPagePath } from "@xsaas/saas-server/modules/content/blog-routing.ts"
import { getMessages } from "@xsaas/i18n/translator.ts";
import { getPathname } from "@xsaas/saas-vinext/i18n/navigation.ts"
import type { Locale } from "@xsaas/app/config/i18n/config.ts"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@xsaas/ui/components/navigation/pagination.tsx"

interface BlogPaginationServerProps {
  // Locale-agnostic list path (e.g. "/blog", "/blog/tags/x") the page links are built from.
  pathname: string;
  currentPage: number;
  totalPages: number;
  locale: Locale;
}

export async function BlogPaginationServer({ currentPage, totalPages, locale, pathname }: BlogPaginationServerProps) {
  const t = await getMessages({ locale, module: clientPaginationMessages });
  // `PaginationLink` renders a plain `<a href>`, so the href must already carry
  // any active locale prefix or pagination can drop the visitor's locale.
  const pageHref = (page: number) => getPathname({ href: getBlogCollectionPagePath({ pathname, page }), locale })
  const pageNumbers = () => {
    const pages: (number | 'ellipsis')[] = [];
    const showEllipsisThreshold = 7;

    if (totalPages <= showEllipsisThreshold) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      if (currentPage <= 3) {
        for (let i = 1; i <= 4; i++) {
          pages.push(i);
        }
        pages.push('ellipsis');
        pages.push(totalPages);
      } else if (currentPage >= totalPages - 2) {
        pages.push(1);
        pages.push('ellipsis');
        for (let i = totalPages - 3; i <= totalPages; i++) {
          pages.push(i);
        }
      } else {
        pages.push(1);
        pages.push('ellipsis');
        pages.push(currentPage - 1);
        pages.push(currentPage);
        pages.push(currentPage + 1);
        pages.push('ellipsis');
        pages.push(totalPages);
      }
    }

    return pages;
  }

  if (totalPages <= 1) {
    return null;
  }


  return (
    <Pagination ariaLabel={t.navAria()}>
      <PaginationContent>
        <PaginationItem>
          {currentPage === 1 ? (
            <PaginationPrevious
              role="link"
              aria-disabled="true"
              tabIndex={-1}
              className="pointer-events-none text-muted-foreground"
              label={t.previous()}
              ariaLabel={t.previousAria()}
            />
          ) : (
            <PaginationPrevious
              href={pageHref(currentPage - 1)}
              label={t.previous()}
              ariaLabel={t.previousAria()}
            />
          )}
        </PaginationItem>

        {pageNumbers().map((page, index) => (
          <PaginationItem key={index}>
            {page === 'ellipsis' ? (
              <PaginationEllipsis label={t.morePages()} />
            ) : (
              <PaginationLink href={pageHref(page)} isActive={currentPage === page}>
                {page}
              </PaginationLink>
            )}
          </PaginationItem>
        ))}

        <PaginationItem>
          {currentPage === totalPages ? (
            <PaginationNext
              role="link"
              aria-disabled="true"
              tabIndex={-1}
              className="pointer-events-none text-muted-foreground"
              label={t.next()}
              ariaLabel={t.nextAria()}
            />
          ) : (
            <PaginationNext
              href={pageHref(currentPage + 1)}
              label={t.next()}
              ariaLabel={t.nextAria()}
            />
          )}
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}
