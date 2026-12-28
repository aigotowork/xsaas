/** @aiPurpose Keep navigation fixtures local while exercising canonical location and selection controls. */
import { useState } from "react";
import { App, ConfigProvider, theme } from "antd";
import zhCN from "antd/locale/zh_CN";
import { Breadcrumb, BreadcrumbList, BreadcrumbItem, BreadcrumbLink, BreadcrumbPage, BreadcrumbSeparator } from "@xsaas/ui/components/navigation/breadcrumb.tsx";
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationPrevious, PaginationNext } from "@xsaas/ui/components/navigation/pagination.tsx";
import { SidebarProvider, Sidebar, SidebarHeader, SidebarContent, SidebarGroup, SidebarGroupLabel, SidebarMenu, SidebarMenuItem, SidebarMenuButton } from "@xsaas/ui/components/navigation/sidebar.tsx";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@xsaas/ui/components/navigation/tabs.tsx";
import { AntdTabs } from "@xsaas/ui/components/navigation/antd-tabs.tsx";
import { useComponentTheme } from "../preview-theme";

export const navigationPreviews = { breadcrumb: BreadcrumbPreview, pagination: PaginationPreview, sidebar: SidebarPreview, tabs: TabsPreview, antdTabs: AntdTabsPreview };

function BreadcrumbPreview() {
  const [page, setPage] = useState("组件");
  return <div className="cw-stack"><Breadcrumb aria-label="样本层级"><BreadcrumbList><BreadcrumbItem><BreadcrumbLink href="#cw-breadcrumb" onClick={(event) => { event.preventDefault(); setPage("设计系统"); }}>设计系统</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbLink href="#cw-breadcrumb" onClick={(event) => { event.preventDefault(); setPage("基础组件"); }}>基础组件</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbPage>{page}</BreadcrumbPage></BreadcrumbItem></BreadcrumbList></Breadcrumb><output aria-live="polite">当前位置：{page}</output></div>;
}

function PaginationPreview() {
  const [page, setPage] = useState(1);
  return <div className="cw-stack"><Pagination ariaLabel="本地样本分页"><PaginationContent><PaginationItem><PaginationPrevious href="#cw-page" label="前页" ariaLabel="上一页" aria-disabled={page === 1} onClick={(event) => { event.preventDefault(); setPage(Math.max(1, page - 1)); }} /></PaginationItem>{[1, 2, 3].map((number) => <PaginationItem key={number}><PaginationLink href="#cw-page" isActive={page === number} aria-label={`第 ${number} 页`} onClick={(event) => { event.preventDefault(); setPage(number); }}>{number}</PaginationLink></PaginationItem>)}<PaginationItem><PaginationNext href="#cw-page" label="后页" ariaLabel="下一页" aria-disabled={page === 3} onClick={(event) => { event.preventDefault(); setPage(Math.min(3, page + 1)); }} /></PaginationItem></PaginationContent></Pagination><output aria-live="polite">第 {page} / 3 页</output></div>;
}

function SidebarPreview() {
  const [selected, setSelected] = useState("主题");
  // The supported inline variant contains the fixture without taking over the host viewport.
  return <SidebarProvider className="cw-sidebar-provider"><Sidebar collapsible="none" closeLabel="关闭侧栏" className="cw-sidebar"><SidebarHeader>设计系统</SidebarHeader><SidebarContent><SidebarGroup><SidebarGroupLabel>本地导航</SidebarGroupLabel><SidebarMenu>{["主题", "组件", "资产"].map((item) => <SidebarMenuItem key={item}><SidebarMenuButton isActive={selected === item} onClick={() => setSelected(item)}>{item}</SidebarMenuButton></SidebarMenuItem>)}<SidebarMenuItem><SidebarMenuButton disabled>归档</SidebarMenuButton></SidebarMenuItem></SidebarMenu></SidebarGroup></SidebarContent></Sidebar><output className="cw-sidebar-selection" aria-live="polite">已选：{selected}</output></SidebarProvider>;
}

function TabsPreview() {
  return <Tabs defaultValue="preview"><TabsList aria-label="样本视图"><TabsTrigger value="preview">预览</TabsTrigger><TabsTrigger value="source">来源</TabsTrigger><TabsTrigger value="disabled" disabled>未启用</TabsTrigger></TabsList><TabsContent value="preview">直接操作真实基础组件。</TabsContent><TabsContent value="source">packages/ui/src/components/navigation/tabs.tsx</TabsContent></Tabs>;
}

function AntdTabsPreview() {
  const { mode, values } = useComponentTheme();
  const [activeKey, setActiveKey] = useState("preview");
  return (
    <ConfigProvider locale={zhCN} theme={{
      algorithm: mode === "dark" ? theme.darkAlgorithm : theme.defaultAlgorithm,
      token: { colorText: "var(--foreground)" },
      components: {
        Tabs: {
          itemColor: "var(--foreground)",
          itemSelectedColor: "var(--foreground)",
          itemHoverColor: "var(--foreground)",
          itemActiveColor: "var(--foreground)",
          inkBarColor: "var(--primary)",
        },
      },
    }}>
      <App className={mode === "dark" ? "dark" : undefined} style={values}>
        <AntdTabs tabListLabel="原生标签样本" activeKey={activeKey} onChange={setActiveKey} items={[
          { key: "preview", label: "预览", children: <p>方向键移动焦点，Enter 激活标签。</p> },
          { key: "source", label: "来源", children: <p>packages/ui/src/components/navigation/antd-tabs.tsx</p> },
          { key: "disabled", label: "未启用", disabled: true },
        ]} />
      </App>
    </ConfigProvider>
  );
}
