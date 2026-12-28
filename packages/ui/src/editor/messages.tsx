"use client";

import { createContext, useContext, type ReactNode } from "react";

type EditorLabel =
  | "addImage"
  | "alert"
  | "alertBody"
  | "alertTitle"
  | "alertVariant"
  | "alignCenter"
  | "alignJustify"
  | "alignLeft"
  | "alignRight"
  | "applyLink"
  | "blockquote"
  | "codeBlock"
  | "colorBlue"
  | "colorBrown"
  | "colorDefault"
  | "colorGray"
  | "colorGreen"
  | "colorOrange"
  | "colorPink"
  | "colorPurple"
  | "colorRed"
  | "colorYellow"
  | "columns"
  | "defaultAlertBody"
  | "defaultAlertTitle"
  | "deleteColumn"
  | "deleteRow"
  | "deleteTable"
  | "errorAddColumn"
  | "errorAddRow"
  | "errorAlert"
  | "errorAlertUpdate"
  | "errorAlertVariant"
  | "errorBlockquote"
  | "errorCodeBlock"
  | "errorCodeLanguage"
  | "errorDeleteColumn"
  | "errorDeleteRow"
  | "errorDeleteTable"
  | "errorHeading"
  | "errorHighlight"
  | "errorHorizontalRule"
  | "errorImageBlock"
  | "errorInvalidLink"
  | "errorLink"
  | "errorList"
  | "errorMark"
  | "errorRemoveHighlight"
  | "errorRemoveLink"
  | "errorTable"
  | "errorTextAlign"
  | "formatHeading"
  | "heading"
  | "highlight"
  | "highlightColors"
  | "highlightText"
  | "horizontalRule"
  | "insertAlert"
  | "insertColumnAfter"
  | "insertColumnBefore"
  | "insertHorizontalRule"
  | "insertRowAbove"
  | "insertRowBelow"
  | "insertTable"
  | "link"
  | "list"
  | "listOptions"
  | "openLink"
  | "pasteLink"
  | "plainText"
  | "removeHighlight"
  | "removeLink"
  | "rows"
  | "selectLanguage"
  | "selectTableCell"
  | "tableOptions"
  | "variantDefault"
  | "variantDestructive"
  | "variantInfo"
  | "variantSuccess"
  | "variantWarning";
type DynamicEditorLabel = "bold" | "italic" | "underline" | "strike" | "code" | "superscript" | "subscript" | "bulletList" | "orderedList" | "taskList" | "undo" | "redo" | "errorUndo" | "errorRedo";

export interface EditorMessages extends Record<EditorLabel, () => string> {
  headingLevel(input: { level: number }): string;
  highlightColor(input: { color: string }): string;
  toggleHighlight(input: { color: string }): string;
  format(key: DynamicEditorLabel): string;
}

const EditorMessagesContext = createContext<EditorMessages | null>(null);

/** @aiPurpose Give reusable editor primitives their caller-owned labels and feedback.
 * @aiUsage Wrap the editor with translated messages; no product catalog is imported by UI. */
export function EditorMessagesProvider({ messages, children }: { messages: EditorMessages; children: ReactNode }) {
  return <EditorMessagesContext value={messages}>{children}</EditorMessagesContext>;
}

/** @aiPurpose Read caller-supplied editor labels without a product catalog dependency.
 * @aiUsage Call under EditorMessagesProvider. */
export function useEditorMessages() {
  const messages = useContext(EditorMessagesContext);
  if (!messages) {
    throw new Error("Editor controls require EditorMessagesProvider");
  }
  return messages;
}
