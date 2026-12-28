import { editorSourcePath } from "./source-path";
import { assetInventory } from "@xsaas/ui/assets/inventory.ts";

const sourceRoot = "packages/ui/src/editor/";
export const editorIcons = assetInventory.filter((entry) => entry.module.includes("/families/editor/"));
const sourceFiles = Object.keys(import.meta.glob("../../../../../packages/ui/src/editor/**/*.{ts,tsx,scss}", { query: "?raw", import: "default" }))
  .filter((path) => !path.includes(".test."))
  .map((path) => path.replace("../../../../../", ""));

export function editorSourcePaths(prefix: string): string {
  return sourceFiles.filter((path) => path.startsWith(`${sourceRoot}${prefix}`)
    && editorCoverage.some((entry) => path === entry.source || path.startsWith(`${entry.source}/`))).join(" ");
}

interface EditorCoverageEntry {
  id: string;
  source: string;
  kind: "control" | "node" | "extension" | "icon" | "utility";
  rendering: "interactive" | "static" | "composed" | "contract";
  states: string[];
}

interface EditorSupportContract {
  source: string;
  purpose: string;
  rendering: "composed" | "contract";
  contracts: string[];
}

export const editorSupportContracts: EditorSupportContract[] = [
  { source: "messages.tsx", purpose: "所选应用消息绑定到真实控件与节点视图", rendering: "composed", contracts: ["EditorMessagesProvider({ messages, children }) → 注入宿主消息函数；useEditorMessages() 要求该上下文", "本模块在 Intl 内通过 useMessages(clientAdminEditorMessages) 绑定标签、动态操作与 ICU 参数，不提供默认文案"] },
  { source: "tiptap-base-extensions.ts", purpose: "真实编辑器与静态 fixture 共用扩展组合", rendering: "composed", contracts: ["getTiptapBaseExtensions({ lowlight?, alertBlockExtension?, codeBlockExtension?, imageExtension?, starterKitConfig? }) → 基础 Extension[]", "本地编辑器注入真实 AlertBlockEditorExtension、图片与链接配置；静态 fixture 注入 StaticCodeBlock"] },
  { source: "lowlight.ts", purpose: "编辑态与静态代码共用规范语法集合", rendering: "composed", contracts: ["sharedLowlight → 规范注册的语言实例；LowlightInstance 为该实例类型", "基础 CodeBlockLowlight 与静态 highlightCode 消费同一语法集合"] },
  { source: "highlight-code.ts", purpose: "真实静态代码 fixture 的语法片段与纯文本回退", rendering: "contract", contracts: ["highlightCode({ code, language? }): RootContent[] → 已注册语言高亮；缺失、不支持或失败时保留纯文本", "StaticCodeBlock 在 fixture 生成时调用；浏览器展示预生成 HTML，不导入 server-only 静态扩展"] },
  { source: "utilities/content.ts", purpose: "外部空值→合法 doc/paragraph；非空文档保留", rendering: "contract", contracts: ["EMPTY_TIPTAP_DOC: JSONContent → doc + paragraph", "toEditableTiptapDoc(content: unknown): JSONContent → 规范化缺失/空 children；不深度验证 schema"] },
  { source: "utilities/editor-utils.ts", purpose: "选择、schema、URI、快捷键与 transaction 契约", rendering: "contract", contracts: [
    "findNodeAtPosition(editor, position): Node | null；isValidPosition(pos): pos is number",
    "isExtensionAvailable(editor, names)、isMarkInSchema(name, editor)、isNodeInSchema(name, editor): boolean",
    "getSelectedNodesOfType(selection, allowedTypes): NodeWithPos[]；isNodeTypeSelected(editor, names?, checkAncestors?): boolean",
    "selectionWithinConvertibleTypes(editor, types?): boolean；withNormalizedBlockSelection({ editor, toggle }): boolean",
    "selectCurrentBlockContent(editor): void；focusNextNode(editor): boolean",
    "updateNodesAttr(tr, targets, name, next): boolean → 更新 transaction，不自行 dispatch",
    "isAllowedUri(uri, protocols?): true | RegExpMatchArray | null；sanitizeUrl(input, baseUrl, protocols?): string",
    "isMac(): boolean；MAC_SYMBOLS: Record<string, string>；formatShortcutKey(key, isMac, capitalize?): string",
    "parseShortcutKeys({ shortcutKeys, delimiter?, capitalize? }): string[]；SR_ONLY: 辅助阅读器样式对象",
  ] },
  { source: "utilities/errors.ts", purpose: "命令 boolean；失败通知订阅/取消订阅", rendering: "contract", contracts: ["runTiptapCommand({ command, id, message, displayMessage?, … }): boolean → 捕获抛错/false；发布失败", "reportTiptapError(options): void → tiptap: 前缀稳定 ID 与诊断日志", "subscribeToTiptapErrors(listener): () => void → 取消订阅；TiptapErrorNotice { id, message, description? }"] },
  { source: "utilities/use-tiptap-editor.ts", purpose: "显式 editor 或 EditorContext；销毁时返回空值", rendering: "contract", contracts: ["useTiptapEditor(providedEditor?): { editor, editorState?, canCommand? }", "优先显式 editor，再读 EditorContext；useEditorState 跟踪 transaction，已销毁实例返回 null"] },
];

export const editorCoverage: EditorCoverageEntry[] = [
  ...[
    ["formatting/mark-button", "加粗、斜体、删除线、代码、下划线、上标、下标；选中/禁用"],
    ["formatting/text-align-button", "左、中、右、两端；选中/禁用"],
    ["formatting/color-highlight-button", "节点背景与颜色；添加/移除"],
    ["formatting/color-highlight-popover", "打开/关闭、文本高亮、清除"],
    ["formatting/link-popover", "打开/关闭、设置/移除链接、安全 URI"],
    ["history/undo-redo-button", "可撤销/可重做/禁用"],
    ["media/image-upload-button", "真实插入命令；本地 fixture 宿主，无上传服务"],
    ["structure/heading-dropdown-menu", "H1–H6/普通段落"],
    ["structure/list-dropdown-menu", "无序、有序、任务列表"],
    ["structure/blockquote-button", "转换/还原"],
    ["structure/code-block-button", "转换/还原；语言选择"],
    ["structure/alert-block-button", "插入、五种样式、标题/正文编辑"],
    ["structure/horizontal-rule-button", "插入"],
    ["table/table-button", "插入表格"],
    ["table/table-dropdown-menu", "选中单元格、行列增删、删除表格、禁用"],
  ].map(([id, state]) => ({ id, source: `${sourceRoot}controls/${id}`, kind: "control" as const, rendering: "interactive" as const, states: [state, "只读宿主"] })),
  ...["structure/heading-button/use-heading.ts", "structure/list-button/use-list.ts"].map((id) => ({
    id, source: `${sourceRoot}controls/${id}`, kind: "control" as const, rendering: "composed" as const,
    states: ["由真实下拉菜单消费 hook/命令；没有独立视觉组件"],
  })),
  ...["alert-block", "blockquote-node", "code-block-node", "heading-node", "horizontal-rule-node", "list-node", "paragraph-node", "table-node"].map((id) => ({
    id, source: `${sourceRoot}nodes/${id}`, kind: "node" as const, rendering: "interactive" as const,
    states: ["完整文档编辑态", "canonical 静态 HTML fixture", ...(id === "code-block-node" ? ["真实 StaticCodeBlock 预生成语法 token"] : [])],
  })),
  { id: "PasteMarkdown", source: `${sourceRoot}extensions/markdown-paste-extension.ts`, kind: "extension", rendering: "interactive", states: ["真实纯文本粘贴→Markdown 解析", "普通文本走默认粘贴"] },
  { id: "NodeBackground", source: `${sourceRoot}extensions/node-background-extension.ts`, kind: "extension", rendering: "interactive", states: ["节点背景添加/移除", "序列化属性"] },
  ...editorIcons.map((entry) => {
    const source = entry.asset.variants.default?.common;
    return { id: entry.exportName, source: source?.origin ? editorSourcePath(source.origin) : entry.module, kind: "icon" as const, rendering: "static" as const, states: ["真实 SVG，语义 binding，currentColor"] };
  }),
  ...editorSupportContracts.map((entry) => ({ id: entry.source, source: `${sourceRoot}${entry.source}`, kind: "utility" as const, rendering: entry.rendering, states: [entry.purpose] })),
];
