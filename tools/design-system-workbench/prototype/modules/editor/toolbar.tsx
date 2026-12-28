import { ColorHighlightButton } from "@xsaas/ui/editor/controls/formatting/color-highlight-button/index.tsx";
import { ColorHighlightPopover } from "@xsaas/ui/editor/controls/formatting/color-highlight-popover/index.tsx";
import { LinkPopover } from "@xsaas/ui/editor/controls/formatting/link-popover/index.tsx";
import { MarkButton } from "@xsaas/ui/editor/controls/formatting/mark-button/index.tsx";
import { TextAlignButton } from "@xsaas/ui/editor/controls/formatting/text-align-button/index.tsx";
import { UndoRedoButton } from "@xsaas/ui/editor/controls/history/undo-redo-button/index.tsx";
import { ImageUploadButton } from "@xsaas/ui/editor/controls/media/image-upload-button/index.tsx";
import { AlertBlockButton, AlertBlockVariantSelector } from "@xsaas/ui/editor/controls/structure/alert-block-button/index.tsx";
import { BlockquoteButton } from "@xsaas/ui/editor/controls/structure/blockquote-button/index.tsx";
import { CodeBlockButton, CodeBlockLanguageSelector } from "@xsaas/ui/editor/controls/structure/code-block-button/index.tsx";
import { HeadingDropdownMenu } from "@xsaas/ui/editor/controls/structure/heading-dropdown-menu/index.tsx";
import { HorizontalRuleButton } from "@xsaas/ui/editor/controls/structure/horizontal-rule-button/index.tsx";
import { ListDropdownMenu } from "@xsaas/ui/editor/controls/structure/list-dropdown-menu/index.tsx";
import { TableButton } from "@xsaas/ui/editor/controls/table/table-button/index.tsx";
import { TableDropdownMenu } from "@xsaas/ui/editor/controls/table/table-dropdown-menu/index.tsx";
import { editorSourcePaths } from "./coverage";

export function EditorToolbar() {
  return <div className="ds-editor-toolbar simple-editor-toolbar" role="group" aria-label="编辑器工具栏">
    <div className="ds-editor-command-group" aria-label="历史" data-design-source={editorSourcePaths("controls/history/")}><UndoRedoButton action="undo" /><UndoRedoButton action="redo" /></div>
    <div className="ds-editor-command-group" aria-label="格式" data-design-source={editorSourcePaths("controls/formatting/")}>
      <MarkButton type="bold" /><MarkButton type="italic" /><MarkButton type="strike" /><MarkButton type="code" /><MarkButton type="underline" /><MarkButton type="superscript" /><MarkButton type="subscript" />
      <ColorHighlightPopover /><ColorHighlightButton mode="node" highlightColor="var(--tt-color-highlight-blue)" label="节点背景" aria-label="节点背景" /><LinkPopover />
    </div>
    <div className="ds-editor-command-group" aria-label="结构" data-design-source={editorSourcePaths("controls/structure/")}><HeadingDropdownMenu /><ListDropdownMenu /><BlockquoteButton /><AlertBlockButton /><AlertBlockVariantSelector /><CodeBlockButton /><CodeBlockLanguageSelector /><HorizontalRuleButton /></div>
    <div className="ds-editor-command-group" aria-label="对齐"><TextAlignButton align="left" /><TextAlignButton align="center" /><TextAlignButton align="right" /><TextAlignButton align="justify" /></div>
    <div className="ds-editor-command-group" aria-label="表格与媒体" data-design-source={`${editorSourcePaths("controls/table/")} ${editorSourcePaths("controls/media/")}`}><TableButton /><TableDropdownMenu hideWhenUnavailable={false} /><ImageUploadButton text="本地媒体" /></div>
  </div>;
}
