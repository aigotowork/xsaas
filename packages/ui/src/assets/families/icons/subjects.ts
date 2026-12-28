/** @aiPurpose Bind subjects icon roles to current sources without exposing vendor choices to consumers. */
import { Activity, Bell, Blocks, BookOpen, Bot, Braces, Building2, Cloud, Code2, CreditCard, Database, FileCode, FileImage, FileJson, FileQuestion, FileText, Fingerprint, Folder, FolderTree, Frame, Gift, Globe, History, ImageIcon, KeyIcon, KeyRound, Layers3, Link2, Lock, LockKeyhole, Map, MessageSquare, Monitor, MonitorSmartphone, Moon, Palette, PieChart, Plug, Rss, Settings, Settings2, Shield, Smartphone, SquareTerminal, Sun, Tag, Terminal, TerminalSquare, User, UserRound, Users, Workflow, Zap } from "lucide-react";

import { lucideAsset } from "./source";

/** @aiPurpose Activity and recent changes.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const ActivityIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.activity", description: "Activity and recent changes",
  component: Activity, source: "Activity",
});

/** @aiPurpose Notifications and inbox activity.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const NotificationIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.notification", description: "Notifications and inbox activity",
  component: Bell, source: "Bell",
});

/** @aiPurpose Composable product modules.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const ModulesIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.modules", description: "Composable product modules",
  component: Blocks, source: "Blocks",
});

/** @aiPurpose Guides and documentation.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const DocumentationIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.documentation", description: "Guides and documentation",
  component: BookOpen, source: "BookOpen",
});

/** @aiPurpose AI assistants and agents.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const AssistantIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.assistant", description: "AI assistants and agents",
  component: Bot, source: "Bot",
});

/** @aiPurpose Structured code or data.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const CodeDataIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.code-data", description: "Structured code or data",
  component: Braces, source: "Braces",
});

/** @aiPurpose Organizations and workspaces.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const OrganizationIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.organization", description: "Organizations and workspaces",
  component: Building2, source: "Building2",
});

/** @aiPurpose Cloud services and edge resources.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const CloudServiceIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.cloud-service", description: "Cloud services and edge resources",
  component: Cloud, source: "Cloud",
});

/** @aiPurpose Code examples and developer tools.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const CodeIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.code", description: "Code examples and developer tools",
  component: Code2, source: "Code2",
});

/** @aiPurpose Billing and payment methods.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const BillingIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.billing", description: "Billing and payment methods",
  component: CreditCard, source: "CreditCard",
});

/** @aiPurpose Database storage and records.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const DatabaseIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.database", description: "Database storage and records",
  component: Database, source: "Database",
});

/** @aiPurpose A code file or executable resource.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const CodeFileIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.code-file", description: "A code file or executable resource",
  component: FileCode, source: "FileCode",
});

/** @aiPurpose An image file in a resource list.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const ImageFileIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.image-file", description: "An image file in a resource list",
  component: FileImage, source: "FileImage",
});

/** @aiPurpose A structured JSON document.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const StructuredFileIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.structured-file", description: "A structured JSON document",
  component: FileJson, source: "FileJson",
});

/** @aiPurpose A question or support request document.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const QuestionDocumentIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.question-document", description: "A question or support request document",
  component: FileQuestion, source: "FileQuestion",
});

/** @aiPurpose A document or content page.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const DocumentIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.document", description: "A document or content page",
  component: FileText, source: "FileText",
});

/** @aiPurpose Passkeys and biometric authentication.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const PasskeyIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.passkey", description: "Passkeys and biometric authentication",
  component: Fingerprint, source: "Fingerprint",
});

/** @aiPurpose A resource folder.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const FolderIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.folder", description: "A resource folder",
  component: Folder, source: "Folder",
});

/** @aiPurpose Hierarchical groups or navigation content.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const ContentHierarchyIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.content-hierarchy", description: "Hierarchical groups or navigation content",
  component: FolderTree, source: "FolderTree",
});

/** @aiPurpose A frame or design canvas.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const CanvasIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.canvas", description: "A frame or design canvas",
  component: Frame, source: "Frame",
});

/** @aiPurpose Promotions and rewards.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const PromotionIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.promotion", description: "Promotions and rewards",
  component: Gift, source: "Gift",
});

/** @aiPurpose Languages and public web access.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const LanguageIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.language", description: "Languages and public web access",
  component: Globe, source: "Globe",
});

/** @aiPurpose Change history and prior revisions.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const HistoryIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.history", description: "Change history and prior revisions",
  component: History, source: "History",
});

/** @aiPurpose Images and the media library.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const MediaIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.media", description: "Images and the media library",
  component: ImageIcon, source: "ImageIcon",
});

/** @aiPurpose API keys and access tokens.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const ApiKeyIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.api-key", description: "API keys and access tokens",
  component: KeyIcon, source: "KeyIcon",
});

/** @aiPurpose Credentials and access keys.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const CredentialIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.credential", description: "Credentials and access keys",
  component: KeyRound, source: "KeyRound",
});

/** @aiPurpose Product layers and composition.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const LayersIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.layers", description: "Product layers and composition",
  component: Layers3, source: "Layers3",
});

/** @aiPurpose A relationship between records.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const RelationshipIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.relationship", description: "A relationship between records",
  component: Link2, source: "Link2",
});

/** @aiPurpose Private or access restricted content.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const PrivateIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.private", description: "Private or access restricted content",
  component: Lock, source: "Lock",
});

/** @aiPurpose Secure authentication and access.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const SecureAccessIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.secure-access", description: "Secure authentication and access",
  component: LockKeyhole, source: "LockKeyhole",
});

/** @aiPurpose A site map or spatial overview.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const SiteMapIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.site-map", description: "A site map or spatial overview",
  component: Map, source: "Map",
});

/** @aiPurpose Messages and conversations.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const MessageIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.message", description: "Messages and conversations",
  component: MessageSquare, source: "MessageSquare",
});

/** @aiPurpose Desktop display and system appearance.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const DesktopIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.desktop", description: "Desktop display and system appearance",
  component: Monitor, source: "Monitor",
});

/** @aiPurpose Desktop and mobile client devices.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const DevicesIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.devices", description: "Desktop and mobile client devices",
  component: MonitorSmartphone, source: "MonitorSmartphone",
});

/** @aiPurpose Dark appearance mode.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const DarkModeIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.dark-mode", description: "Dark appearance mode",
  component: Moon, source: "Moon",
});

/** @aiPurpose Color and appearance choices.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const AppearanceIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.appearance", description: "Color and appearance choices",
  component: Palette, source: "Palette",
});

/** @aiPurpose Analytics and proportional results.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const AnalyticsIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.analytics", description: "Analytics and proportional results",
  component: PieChart, source: "PieChart",
});

/** @aiPurpose Connected applications and integrations.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const ConnectionIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.connection", description: "Connected applications and integrations",
  component: Plug, source: "Plug",
});

/** @aiPurpose A publication or update feed.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const UpdatesIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.updates", description: "A publication or update feed",
  component: Rss, source: "Rss",
});

/** @aiPurpose General settings and preferences.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const SettingsIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.settings", description: "General settings and preferences",
  component: Settings, source: "Settings",
});

/** @aiPurpose System configuration and controls.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const ConfigurationIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.configuration", description: "System configuration and controls",
  component: Settings2, source: "Settings2",
});

/** @aiPurpose Security policy and protection.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const SecurityIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.security", description: "Security policy and protection",
  component: Shield, source: "Shield",
});

/** @aiPurpose Mobile devices and small screens.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const MobileIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.mobile", description: "Mobile devices and small screens",
  component: Smartphone, source: "Smartphone",
});

/** @aiPurpose A command line terminal.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const TerminalIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.terminal", description: "A command line terminal",
  component: SquareTerminal, source: "SquareTerminal",
});

/** @aiPurpose Light appearance mode.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const LightModeIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.light-mode", description: "Light appearance mode",
  component: Sun, source: "Sun",
});

/** @aiPurpose Content tags and categories.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const TagIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.tag", description: "Content tags and categories",
  component: Tag, source: "Tag",
});

/** @aiPurpose A shell command or console.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const CommandIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.command", description: "A shell command or console",
  component: Terminal, source: "Terminal",
});

/** @aiPurpose A command console destination.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const CommandConsoleIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.command-console", description: "A command console destination",
  component: TerminalSquare, source: "TerminalSquare",
});

/** @aiPurpose The active account or person.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const AccountIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.account", description: "The active account or person",
  component: User, source: "User",
});

/** @aiPurpose A personal profile.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const ProfileIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.profile", description: "A personal profile",
  component: UserRound, source: "UserRound",
});

/** @aiPurpose Team members and groups.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const TeamIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.team", description: "Team members and groups",
  component: Users, source: "Users",
});

/** @aiPurpose A workflow with connected steps.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const WorkflowIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.workflow", description: "A workflow with connected steps",
  component: Workflow, source: "Workflow",
});

/** @aiPurpose A fast or highlighted capability.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const CapabilityIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.subject.capability", description: "A fast or highlighted capability",
  component: Zap, source: "Zap",
});
