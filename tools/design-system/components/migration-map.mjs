const uiGroups = {
  actions: ['button', 'button-group', 'shiny-button'],
  'data-display': ['avatar', 'badge', 'card', 'table'],
  feedback: ['alert', 'skeleton', 'spinner', 'sonner'],
  forms: ['checkbox', 'form', 'input', 'label', 'select', 'textarea'],
  layout: ['accordion', 'collapsible', 'scroll-area', 'separator'],
  navigation: ['breadcrumb', 'pagination', 'sidebar', 'tabs'],
  overlays: ['alert-dialog', 'command', 'dialog', 'dropdown-menu', 'popover', 'sheet', 'tooltip'],
};
const iconGroups = {
  alignment: ['align-center', 'align-justify', 'align-left', 'align-right'],
  formatting: ['bold', 'italic', 'underline', 'strike', 'superscript', 'subscript', 'code2', 'highlighter'],
  headings: ['heading', 'heading-one', 'heading-two', 'heading-three', 'heading-four', 'heading-five', 'heading-six'],
  structure: ['list', 'list-ordered', 'list-todo', 'table', 'table-row-plus', 'table-column-plus'],
  commands: ['ban', 'check', 'copy', 'corner-down-left', 'external-link', 'redo2', 'trash', 'undo2'],
  content: ['alert-circle', 'blockquote', 'code-block', 'horizontal-rule', 'image-plus', 'link'],
  navigation: ['chevron-down'],
};
const controlGroups = {
  formatting: ['color-highlight-button', 'color-highlight-popover', 'link-popover', 'mark-button', 'text-align-button'],
  structure: ['alert-block-button', 'blockquote-button', 'code-block-button', 'heading-button', 'heading-dropdown-menu', 'horizontal-rule-button', 'list-button', 'list-dropdown-menu'],
  table: ['table-button', 'table-dropdown-menu'],
  history: ['undo-redo-button'],
  media: ['image-upload-button'],
};

// Longest prefix wins. Entries describe ownership, not a second component catalogue.
const relocations = [
  ...Object.entries(uiGroups).flatMap(([group, names]) => names.map((name) => [`src/components/ui/${name}`, `src/design-system/components/${group}/${name}`])),
  ...Object.entries(iconGroups).flatMap(([group, names]) => names.map((name) => [`src/components/tiptap-icons/${name}-icon`, `src/design-system/editor/icons/${group}/${name}-icon`])),
  ...Object.entries(controlGroups).flatMap(([group, names]) => names.map((name) => [`src/components/tiptap-ui/${name}`, `src/design-system/editor/controls/${group}/${name}`])),
  ...Object.entries(uiGroups).flatMap(([group, names]) => names.map((name) => ['src/design-system/components/' + name, 'src/design-system/components/' + group + '/' + name])),
  ['src/components/tiptap-ui/copy-markdown-button', 'src/app/[locale]/(app)/(admin)/admin/cms/_components/editor/copy-markdown-button'],
  ['src/components/tiptap-node/image-upload-node', 'src/app/[locale]/(app)/(admin)/admin/cms/_components/editor/image-upload-node'],
  ['src/components/tiptap-node/image-node/image-node-extension', 'src/lib/cms/rendering/cms-image-extension'],
  ['src/components/tiptap-node/image-node', 'src/design-system/editor/nodes/image-node'],
  ['src/components/tiptap-node', 'src/design-system/editor/nodes'],
  ['src/components/tiptap-extension', 'src/design-system/editor/extensions'],
  ['src/components/tiptap-templates/simple', 'src/app/[locale]/(app)/(admin)/admin/cms/_components/editor/simple'],
  ['src/lib/tiptap-utils', 'src/design-system/editor/utilities/editor-utils'],
  ['src/lib/tiptap-errors', 'src/design-system/editor/utilities/errors'],
  ['src/lib/tiptap-content', 'src/design-system/editor/utilities/content'],
  ['src/hooks/use-tiptap-editor', 'src/design-system/editor/utilities/use-tiptap-editor'],
].sort((a, b) => b[0].length - a[0].length);

export function relocatePath(value) {
  for (const [from, to] of relocations) {
    if (value === from || value.startsWith(`${from}/`) || value.startsWith(`${from}.`)) {
      return to + value.slice(from.length);
    }
  }
  return value;
}

export function getReferenceRelocations(files) {
  // Registry landing paths also occur as synthetic filenames in rule tests.
  // They need rewriting only while a real landing file is being moved.
  return relocations.filter(([from]) => !from.startsWith('src/design-system/components/') || files.some((file) => file === from || file.startsWith(from + '.') || file.startsWith(from + '/')));
}
