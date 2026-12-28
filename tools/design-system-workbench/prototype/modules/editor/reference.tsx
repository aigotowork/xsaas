import { editorSourcePath } from "./source-path";
import { useState } from "react";
import { AssetView } from "@xsaas/ui/assets/asset-view.tsx";
import { resolveAsset } from "@xsaas/ui/assets/resolve.ts";
import { editorCoverage, editorIcons, editorSupportContracts } from "./coverage";

/**
 * @aiPurpose Inspect canonical editor glyphs against the selected canvas color mode.
 * @aiUsage Render within the workbench editor module; its local search only filters the inventory.
 */
export function EditorIconGallery({ mode }: { mode: "light" | "dark" }) {
  const [query, setQuery] = useState("");
  const visible = editorIcons.filter((entry) => `${entry.exportName} ${entry.module}`.toLowerCase().includes(query.toLowerCase()));
  return <section className="ds-editor-reference" aria-label="编辑器图标目录">
    <div className="ds-editor-actions"><h4>编辑器图标 · {visible.length} / {editorIcons.length}</h4><input type="search" maxLength={100} aria-label="搜索编辑器图标" placeholder="名称或分类" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
    <div className="ds-editor-icons">{visible.map((entry) => {
      const resolved = resolveAsset({ asset: entry.asset, theme: { style: "default", mode } });
      return <figure key={entry.asset.name} data-design-source={resolved.source.origin ? editorSourcePath(resolved.source.origin) : undefined}><AssetView asset={resolved} decorative className="ds-editor-glyph" /><figcaption><strong>{entry.exportName}</strong><code>{resolved.source.origin}</code></figcaption></figure>;
    })}</div>
    {visible.length === 0 && <p>没有匹配的编辑器图标。</p>}
  </section>;
}

/**
 * @aiPurpose Expose nonvisual editor contracts alongside their canonical implementation paths.
 * @aiUsage Render in the editor reference panel without constructing an editor instance.
 */
export function EditorContracts() {
  return <section className="ds-editor-reference" aria-label="编辑器来源与契约">
    <details open><summary>宿主与渲染边界</summary><dl className="ds-editor-contracts">
      <dt>内容与状态</dt><dd>同一 TipTap 实例保留本地文档；切换样本会替换当前内容。隐藏页面保留实例；卸载时销毁。没有 CMS 读取、自动保存或上传。</dd>
      <dt>消息与 Ant Design</dt><dd>所选应用 zh 目录经 Intl、生成消息描述符和 EditorMessagesProvider 绑定给真实控件及节点；同一范围提供 App + ConfigProvider。mode 只选择 defaultAlgorithm / darkAlgorithm；Ocean CSS 不提供独立的 AntD seed。弹层保留在当前模块。</dd>
      <dt>媒体</dt><dd>真实 ImageUploadButton 执行 imageUpload 插入命令。LocalMediaFixture 提供明确的本地占位与内置图片 callback。生产上传、进度、取消和媒体库需由宿主另行提供。</dd>
      <dt>静态节点</dt><dd>固定样本由 AlertBlockExtension、HorizontalRule、StaticCodeBlock 和共享基础扩展生成。StaticCodeBlock 依赖 server-only，预生成真实 HTML，浏览器不绕过该边界。当前文档预览使用 editor.getHTML()，代码不含服务端语法 token。</dd>
      <dt>工具类</dt><dd>utility 没有独立视觉输出。下列签名记录其真实责任；命令、空文档规范化、错误订阅和 EditorContext 在本模块实际消费。</dd>
    </dl></details>
    <details><summary>宿主与工具 · {editorSupportContracts.length} 个源码模块</summary><dl className="ds-editor-contracts">{editorSupportContracts.map((item) => <div key={item.source} data-design-source={`packages/ui/src/editor/${item.source}`} data-rendering={item.rendering}><dt><code>{item.source}</code></dt><dd>{item.contracts.map((contract) => <p key={contract}><code>{contract}</code></p>)}</dd></div>)}</dl></details>
    <details><summary>真实覆盖与来源 · {editorCoverage.length} 项</summary><div className="ds-editor-table-scroll"><table className="ds-editor-coverage"><thead><tr><th>类型 / 入口</th><th>来源</th><th>状态 / 接入方式</th></tr></thead><tbody>{editorCoverage.map((entry) => <tr key={`${entry.kind}/${entry.id}`}><td>{entry.kind}<br /><strong>{entry.id}</strong></td><td><code>{entry.source}</code></td><td>{entry.rendering}<br />{entry.states.join("；")}</td></tr>)}</tbody></table></div></details>
  </section>;
}

