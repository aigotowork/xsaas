/** @aiPurpose Document public chrome states with real navigation and isolated client stores. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { DEFAULT_LOCALE, ENABLED_LOCALES, LOCALE_LABELS, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientNavMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { SITE_NAME } from "@xsaas/app/config/constants.ts";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import { useNavStore } from "@xsaas/saas-client/runtime/state/nav.ts";
import { Navigation } from "./navigation";
import { NavigationWithCmsLinks } from "./navigation-with-cms-links";
import { SiteShell } from "./site-shell";
import { NavigationWithCmsLinksFallback } from "./navigation-with-cms-links-fallback";
import { NavigationActionSkeleton, NavigationLinksSkeleton, NavigationShell } from "./navigation-shell";
import { GithubStarsBadge, GithubStarsBadgeFallback } from "./github-stars-badge";
import { LogoLockup } from "./logo";
import { Footer } from "./footer";
import LocaleSwitcher from "./locale-switcher";

const meta = {
  title: "Public site/Navigation/Chrome",
  component: Navigation,
  subcomponents: { NavigationWithCmsLinks, SiteShell, NavigationWithCmsLinksFallback, NavigationShell, NavigationActionSkeleton, NavigationLinksSkeleton, GithubStarsBadge, GithubStarsBadgeFallback, LogoLockup, Footer, LocaleSwitcher },
  args: { hasBlogPosts: true, hasDocsPages: true },
  parameters: { docs: { description: { component: "Production public navigation with anonymous, loading and content-disabled inputs. Store snapshots are restored per scenario. Locale menus inspect enabled choices without changing cookies or loading another document; preferences Actions are host-aliased. GitHub counts use the existing host stub. CMS availability reads and the SiteShell RSC boundary remain application integration concerns." } } },
  beforeEach() {
    const session = useSessionStore.getState();
    const nav = useNavStore.getState();
    useSessionStore.setState({ session: null, isLoading: false });
    useNavStore.setState({ isOpen: false });
    return () => {
      useSessionStore.setState(session);
      useNavStore.setState(nav);
    };
  },
} satisfies Meta<typeof Navigation>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Anonymous: Story = {};
export const ConfiguredCollections: Story = { render: () => <NavigationWithCmsLinks /> };
export const SharedSiteShell: Story = {
  render: () => <SiteShell params={Promise.resolve({ locale: DEFAULT_LOCALE })}><h1 className="p-6">Public reading workspace</h1></SiteShell>,
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("main")).toBeVisible();
    await expect(canvas.getAllByRole("main")).toHaveLength(1);
    await expect(await canvas.findByRole("contentinfo")).toBeVisible();
  },
};
export const ShellWithoutFooter: Story = {
  render: () => <SiteShell params={Promise.resolve({ locale: DEFAULT_LOCALE })} renderFooter={false}><h1 className="p-6">Authentication content boundary</h1></SiteShell>,
  async play({ canvasElement }) {
    await expect(within(canvasElement).queryByRole("contentinfo")).not.toBeInTheDocument();
  },
};
export const ContentUnavailable: Story = { args: { hasBlogPosts: false, hasDocsPages: false } };
export const SessionLoading: Story = {
  beforeEach() {
    useSessionStore.setState({ isLoading: true });
  },
};
export const SuspenseFallback: Story = { render: () => <NavigationWithCmsLinksFallback /> };
export const ShellSkeletons: Story = {
  render: () => <NavigationShell><div className="flex items-center gap-3"><NavigationLinksSkeleton /><NavigationActionSkeleton /></div></NavigationShell>,
};

export const MobileMenu: Story = {
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const messages = await getMessages({ locale, module: clientNavMessages });
    const trigger = canvas.queryByRole("button", { name: messages.openMenu() });
    // Desktop uses persistent links; the drawer is a narrow-screen interaction.
    if (!trigger) {
      await expect(canvas.getByRole("link", { name: SITE_NAME })).toBeVisible();
      return;
    }
    await userEvent.click(trigger);
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog");
    await expect(dialog).toHaveAccessibleName();
    await expect(within(dialog).getAllByRole("link").length).toBeGreaterThan(2);
  },
};

export const FooterLinks: Story = {
  render: () => <Footer params={Promise.resolve({ locale: DEFAULT_LOCALE })} />,
  async play({ canvasElement }) {
    const footer = await within(canvasElement).findByRole("contentinfo");
    await expect(within(footer).getAllByRole("navigation")).toHaveLength(3);
  },
};

export const BrandAndStatistics: Story = {
  render: () => <div className="flex flex-wrap items-center gap-6 p-6"><LogoLockup /><GithubStarsBadge locale={DEFAULT_LOCALE} /><GithubStarsBadgeFallback size="sm" /></div>,
};

export const EnabledLanguages: Story = {
  render: () => <div className="p-6"><LocaleSwitcher /></div>,
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    if (ENABLED_LOCALES.length <= 1) {
      await expect(canvas.queryByRole("button")).not.toBeInTheDocument();
      return;
    }
    await userEvent.click(canvas.getByRole("button"));
    const menu = await within(canvasElement.ownerDocument.body).findByRole("menu");
    await waitFor(async () => {
      await expect(menu).toBeVisible();
      for (const locale of ENABLED_LOCALES) {
        await expect(within(menu).getByRole("menuitem", { name: LOCALE_LABELS[locale] })).toBeVisible();
      }
    });
  },
};

export const ChineseDark: Story = { globals: { locale: "zh", theme: "dark" } };
