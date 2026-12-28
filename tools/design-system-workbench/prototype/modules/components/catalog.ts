/** @aiPurpose Bind one real preview to each canonical production component source module. */
import type { ComponentType } from "react";
import { actionPreviews } from "./previews/actions";
import { contentPreviews } from "./previews/content";
import { dataPreviews } from "./previews/data-display";
import { feedbackPreviews } from "./previews/feedback";
import { formPreviews } from "./previews/forms";
import { layoutPreviews } from "./previews/layout";
import { navigationPreviews } from "./previews/navigation";
import { overlayPreviews } from "./previews/overlays";

export const componentCategories = [
  { id: "actions", label: "操作" }, { id: "content", label: "内容" }, { id: "data-display", label: "数据展示" },
  { id: "feedback", label: "反馈" }, { id: "forms", label: "表单" },
  { id: "layout", label: "布局" }, { id: "navigation", label: "导航" }, { id: "overlays", label: "浮层" },
] as const;

interface ComponentEntry {
  id: string;
  name: string;
  category: typeof componentCategories[number]["id"];
  purpose: string;
  source: string;
  states: string[];
  status: "rendered";
  Preview: ComponentType;
}

export const componentCoverage: ComponentEntry[] = [
  entry({ id: "button", name: "Button", category: "actions", purpose: "操作层级、尺寸与不可用状态", states: ["六种变体", "三种尺寸", "禁用", "点击反馈"], Preview: actionPreviews.button }),
  entry({ id: "button-group", name: "ButtonGroup", category: "actions", purpose: "关联操作的连续分组", states: ["分组", "选中", "禁用"], Preview: actionPreviews.buttonGroup }),
  entry({ id: "shiny-button", name: "ShinyButton", category: "actions", purpose: "带动态光泽的可选操作样式", states: ["动画", "点击反馈"], Preview: actionPreviews.shinyButton }),
  entry({ id: "cms-icon", name: "CmsIcon", category: "content", purpose: "对比图标的继承颜色、指定颜色与固定原色", states: ["继承颜色", "指定颜色", "固定渐变", "重复图标"], Preview: contentPreviews.cmsIcon }),
  entry({ id: "cms-navigation-node-icon", name: "CmsNavigationNodeIcon", category: "content", purpose: "导航节点的已选图标与页面、分组回退", states: ["页面回退", "分组回退", "回退指定颜色", "已选图标"], Preview: contentPreviews.cmsNavigationNodeIcon }),
  entry({ id: "avatar", name: "Avatar", category: "data-display", purpose: "本地图像、无图像与失败回退", states: ["图像", "文字回退", "失败回退"], Preview: dataPreviews.avatar }),
  entry({ id: "badge", name: "Badge", category: "data-display", purpose: "轻量状态与分类标记", states: ["默认", "次要", "描边", "危险"], Preview: dataPreviews.badge }),
  entry({ id: "card", name: "Card", category: "data-display", purpose: "标题、说明、内容和操作的组合表面", states: ["完整组合", "本地操作"], Preview: dataPreviews.card }),
  entry({ id: "table", name: "Table", category: "data-display", purpose: "语义表格、选中行与空结果", states: ["行数据", "选中", "空结果"], Preview: dataPreviews.table }),
  entry({ id: "alert", name: "Alert", category: "feedback", purpose: "默认与危险消息反馈", states: ["默认", "危险"], Preview: feedbackPreviews.alert }),
  entry({ id: "skeleton", name: "Skeleton", category: "feedback", purpose: "内容读取前的占位骨架", states: ["加载中", "已加载"], Preview: feedbackPreviews.skeleton }),
  entry({ id: "sonner", name: "Toaster", category: "feedback", purpose: "可关闭、可撤销的本地通知", states: ["成功", "错误", "操作撤销"], Preview: feedbackPreviews.sonner }),
  entry({ id: "spinner", name: "Spinner", category: "feedback", purpose: "带可访问状态的等待指示", states: ["三种尺寸", "显示/隐藏"], Preview: feedbackPreviews.spinner }),
  entry({ id: "checkbox", name: "Checkbox", category: "forms", purpose: "受控选择、混合与禁用状态", states: ["未选/已选", "混合", "禁用"], Preview: formPreviews.checkbox }),
  entry({ id: "form", name: "Form", category: "forms", purpose: "真实 React Hook Form 字段与验证消息", states: ["输入", "验证错误", "提交成功"], Preview: formPreviews.form }),
  entry({ id: "input", name: "Input", category: "forms", purpose: "文本字段、禁用与错误语义", states: ["可编辑", "禁用", "错误"], Preview: formPreviews.input }),
  entry({ id: "label", name: "Label", category: "forms", purpose: "标签关联与点击聚焦", states: ["字段关联", "聚焦"], Preview: formPreviews.label }),
  entry({ id: "select", name: "Select", category: "forms", purpose: "带分组与禁用选项的受控选择", states: ["选中", "展开", "禁用选项"], Preview: formPreviews.select }),
  entry({ id: "textarea", name: "Textarea", category: "forms", purpose: "多行输入与长度反馈", states: ["可编辑", "禁用", "错误"], Preview: formPreviews.textarea }),
  entry({ id: "accordion", name: "Accordion", category: "layout", purpose: "单项展开的关联内容", states: ["展开", "收起", "禁用"], Preview: layoutPreviews.accordion }),
  entry({ id: "collapsible", name: "Collapsible", category: "layout", purpose: "保留工作上下文的局部收纳", states: ["展开", "收起"], Preview: layoutPreviews.collapsible }),
  entry({ id: "scroll-area", name: "ScrollArea", category: "layout", purpose: "有限高度的内容滚动区", states: ["溢出内容", "滚动"], Preview: layoutPreviews.scrollArea }),
  entry({ id: "separator", name: "Separator", category: "layout", purpose: "水平与垂直的语义分隔", states: ["水平", "垂直"], Preview: layoutPreviews.separator }),
  entry({ id: "breadcrumb", name: "Breadcrumb", category: "navigation", purpose: "本地层级返回与当前位置", states: ["可返回", "当前位置"], Preview: navigationPreviews.breadcrumb }),
  entry({ id: "pagination", name: "Pagination", category: "navigation", purpose: "受控页码与前后页操作", states: ["当前页", "前后页", "边界禁用"], Preview: navigationPreviews.pagination }),
  entry({ id: "sidebar", name: "Sidebar", category: "navigation", purpose: "内联侧栏与本地导航选择", states: ["内联布局", "选中", "禁用"], Preview: navigationPreviews.sidebar }),
  entry({ id: "tabs", name: "Tabs", category: "navigation", purpose: "关联页签与面板切换", states: ["选中", "切换", "禁用"], Preview: navigationPreviews.tabs }),
  entry({ id: "antd-tabs", name: "AntdTabs", category: "navigation", purpose: "保留原生键盘与溢出结构的标签集合", states: ["受控选中", "方向键聚焦", "Enter 激活", "禁用"], Preview: navigationPreviews.antdTabs }),
  entry({ id: "alert-dialog", name: "AlertDialog", category: "overlays", purpose: "本地重置前的明确确认", states: ["打开", "取消", "确认"], Preview: overlayPreviews.alertDialog }),
  entry({ id: "command", name: "Command", category: "overlays", purpose: "调用方筛选的本地命令选择", states: ["查询", "选择", "空结果", "禁用"], Preview: overlayPreviews.command }),
  entry({ id: "dialog", name: "Dialog", category: "overlays", purpose: "带标题和说明的聚焦输入", states: ["打开", "输入", "保存/关闭"], Preview: overlayPreviews.dialog }),
  entry({ id: "dropdown-menu", name: "DropdownMenu", category: "overlays", purpose: "菜单动作与复选状态", states: ["打开", "动作", "复选", "禁用"], Preview: overlayPreviews.dropdownMenu }),
  entry({ id: "popover", name: "Popover", category: "overlays", purpose: "局部次要选项与即时反馈", states: ["打开", "输入", "关闭"], Preview: overlayPreviews.popover }),
  entry({ id: "sheet", name: "Sheet", category: "overlays", purpose: "侧边抽屉中的支持内容", states: ["打开", "编辑", "关闭"], Preview: overlayPreviews.sheet }),
  entry({ id: "tooltip", name: "Tooltip", category: "overlays", purpose: "鼠标、键盘与触屏可达的提示", states: ["悬停", "聚焦", "点击提示"], Preview: overlayPreviews.tooltip }),
];

function entry(item: Omit<ComponentEntry, "source" | "status">): ComponentEntry {
  return { ...item, source: `packages/ui/src/components/${item.category}/${item.id}.tsx`, status: "rendered" };
}
