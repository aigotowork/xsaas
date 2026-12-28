import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createServer} from 'vite';
import {chromium} from 'playwright';
import {expect} from 'playwright/test';
import {discoverComponentSources} from '../../../../tools/component-sources.mjs';
const server=process.argv[2] ? null : await createServer({configFile:fileURLToPath(new URL('./vite.config.mts',import.meta.url))});
if(server) {
 await server.listen();
}
const target=process.argv[2] ?? server.resolvedUrls.local[0];
const browser=await chromium.launch();
const errors=[];
const results=[];
const expected=await discoverComponentSources();
try{
 const page=await browser.newPage({viewport:{width:1200,height:900}});
 page.setDefaultTimeout(8000);
 page.on('pageerror',e=>errors.push(e.message));
 const external=[];
 page.on('request',r=>{
  if(/^https?:/.test(r.url()) && !r.url().startsWith(target)) {
   external.push(r.url());
  }
 });
 await page.goto(target,{timeout:45000,waitUntil:'domcontentloaded'});
 await expect(page.getByRole('heading',{name:`基础组件 ${expected.length}`,exact:true})).toBeVisible({timeout:30000});
 const samples=page.locator('[data-design-source]');
 const actual=await samples.evaluateAll(nodes=>nodes.map(n=>n.dataset.designSource));
 assert.deepEqual(actual.sort(),expected.sort());
 results.push({scenario:'independent canonical file coverage',count:actual.length});
 const require=createRequire(import.meta.resolve('@storybook/addon-a11y'));
 await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
 for(const mode of ['light','dark']) {
  if(mode==='dark') {
   await page.getByRole('button',{name:'Harness mode: light'}).click();
  }
  const accessibility=await page.evaluate(async()=>{
   const result=await window.axe.run(document,{runOnly:{type:'rule',values:['aria-input-field-name','aria-prohibited-attr']}});
   return result.violations.map(violation=>({id:violation.id,nodes:violation.nodes.map(node=>({html:node.html,target:node.target}))}));
  });
  assert.deepEqual(accessibility,[],`fixture ARIA semantics in ${mode}`);
 }
 await page.getByRole('button',{name:'Harness mode: dark'}).click();
 results.push({scenario:'named input/listbox and valid ARIA attributes in light/dark defaults'});
 const sample=id=>page.locator(`[data-component="${id}"]`);
 const category=page.getByLabel('组件分组',{exact:true});
 for(const name of ['actions','data-display','feedback','forms','layout','navigation','overlays']){
  await category.selectOption(name);
  const count=expected.filter(source=>source.includes(`/components/${name}/`)).length;
  await expect(page.locator('[data-component]:visible')).toHaveCount(count);
 }
 await category.selectOption('all');
 await sample('button').getByRole('button',{name:'default',exact:true}).click();
 await expect(sample('button')).toContainText('已操作 1 次');
 await page.getByLabel('搜索组件').fill('no-such-component');
 await expect(page.getByText('没有匹配组件。调整搜索或分组。')).toBeVisible();
 await page.getByLabel('搜索组件').fill('');
 await expect(sample('button')).toContainText('已操作 1 次');
 await page.getByRole('button',{name:'检查主色',exact:true}).click();
 await expect(page.getByRole('status',{name:'Selected token'})).toHaveText('--primary');
 results.push({scenario:'seven groups, search, retained state and token selection'});
 await category.selectOption('forms');
 await sample('checkbox').getByRole('checkbox',{name:/接收更新/}).check();
 await expect(sample('checkbox')).toContainText('已选');
 await sample('form').getByRole('button',{name:'验证并保存'}).click();
 await expect(sample('form').getByText('至少输入两个字符')).toBeVisible();
 await expect(sample('form').getByRole('textbox',{name:'样本名称'})).toHaveAttribute('aria-invalid','true');
 await sample('form').getByRole('textbox',{name:'样本名称'}).fill('Ocean sample');
 await sample('form').getByRole('button',{name:'验证并保存'}).click();
 await expect(sample('form')).toContainText('已保存：Ocean sample');
 await sample('label').getByText('点击标签聚焦字段').click();
 await expect(sample('label').getByRole('textbox')).toBeFocused();
 await sample('select').getByRole('combobox',{name:'工作区'}).click();
 await page.getByRole('option',{name:'团队',exact:true}).click();
 await expect(sample('select')).toContainText('当前：团队');
 results.push({scenario:'checkbox, provider-backed form error/recovery, label focus and controlled select'});
 await category.selectOption('layout');
 await sample('collapsible').getByRole('button',{name:'展开来源详情'}).click();
 await expect(sample('collapsible').getByText('共享语义变量 → 真实基础组件 → 当前预览。')).toBeVisible();
 await sample('accordion').getByRole('button',{name:'组件来源'}).click();
 await expect(sample('accordion').getByText('直接消费 packages/ui/src/components。')).toBeVisible();
 results.push({scenario:'accordion and collapsible disclosure'});
 await category.selectOption('navigation');
 await sample('pagination').getByRole('link',{name:'下一页'}).click();
 await expect(sample('pagination')).toContainText('第 2 / 3 页');
 await sample('sidebar').getByRole('button',{name:'资产',exact:true}).click();
 await expect(sample('sidebar')).toContainText('已选：资产');
 await sample('tabs').getByRole('tab',{name:'来源',exact:true}).click();
 await expect(sample('tabs').getByRole('tabpanel',{name:'来源',exact:true})).toContainText('navigation/tabs.tsx');
 const nativeTabs=sample('antd-tabs');
 const nativeList=nativeTabs.getByRole('tablist',{name:'原生标签样本'});
 // rc-tabs includes its live position announcement in the focused tab's accessible name.
 const nativePreview=nativeList.getByRole('tab',{name:/^(?:Tab \d+ of \d+\s*)?预览$/});
 const nativeSource=nativeList.getByRole('tab',{name:/^(?:Tab \d+ of \d+\s*)?来源$/});
 await nativePreview.focus();
 await nativePreview.press('ArrowRight');
 await expect(nativeSource).toBeFocused();
 await expect(nativePreview).toHaveAttribute('aria-selected','true');
 await nativeSource.press('Enter');
 await expect(nativeSource).toHaveAttribute('aria-selected','true');
 await expect(nativeTabs.getByRole('tabpanel',{name:/^(?:Tab \d+ of \d+\s*)?来源$/})).toContainText('navigation/antd-tabs.tsx');
 await expect(nativeList.getByRole('tab',{name:'未启用',exact:true})).toHaveAttribute('aria-disabled','true');
 await expect(nativeList.locator("button[aria-haspopup='listbox']")).toHaveCount(0);
 results.push({scenario:'pagination, real inline sidebar, Base UI and native AntD tabs selection'});
 await category.selectOption('overlays');
 await sample('alert-dialog').getByRole('button',{name:'确认重置样本'}).click();
 await expect(page.getByRole('alertdialog',{name:'重置本地样本？'})).toBeVisible();
 await page.getByRole('button',{name:'确认重置',exact:true}).click();
 await expect(sample('alert-dialog')).toContainText('已确认 1 次');
 await sample('dialog').getByRole('button',{name:'编辑样本名称'}).click();
 const dialog=page.getByRole('dialog',{name:'编辑样本',exact:true});
 await dialog.getByLabel('样本名称').fill('Updated');
 await dialog.getByRole('button',{name:'保存名称'}).click();
 await expect(sample('dialog')).toContainText('已保存：Updated');
 await sample('dropdown-menu').getByRole('button',{name:'样本操作菜单'}).click();
 await page.getByRole('menuitemcheckbox',{name:'显示网格'}).click();
 await expect(sample('dropdown-menu')).toContainText('网格关');
 await page.keyboard.press('Escape');
 await expect(page.getByRole('menu')).toBeHidden();
 await sample('command').getByRole('combobox',{name:'搜索本地命令'}).fill('没有');
 await expect(sample('command').getByText('没有匹配命令')).toBeVisible();
 await sample('command').getByRole('combobox',{name:'搜索本地命令'}).fill('主题');
 await sample('command').getByRole('option',{name:'切换主题'}).click();
 await expect(sample('command')).toContainText('切换主题');
 await sample('sheet').getByRole('button',{name:'打开样本抽屉'}).click();
 const sheet=page.getByRole('dialog',{name:'样本详情'});
 await sheet.getByLabel('笔记').fill('Drawer note');
 await sheet.getByRole('button',{name:'完成'}).click();
 await expect(sample('sheet')).toContainText('Drawer note');
 await sample('tooltip').getByRole('button',{name:'查看变量提示'}).click();
 await expect(page.getByRole('tooltip')).toContainText('--primary');
 await page.keyboard.press('Escape');
 results.push({scenario:'confirmation, dialog edit/save, menu checkbox, command search/selection, sheet and tooltip'});
 for(const style of ['default','ocean']){
  if(style==='ocean') {
   await page.getByRole('button',{name:'Harness theme: default'}).click();
  }
  for(const mode of ['light','dark']){
   if(mode==='dark') {
    await page.getByRole('button',{name:'Harness mode: light'}).click();
   }
   await page.getByRole('button',{name:'Harness edit'}).click();
   await sample('popover').getByRole('button',{name:'打开显示选项'}).click();
   const popover=page.getByRole('dialog',{name:'显示选项'});
   await expect(popover).toBeVisible();
   assert.equal(await popover.evaluate(n=>getComputedStyle(n).getPropertyValue('--primary').trim()),'oklch(0.6 0.2 140)');
   await expect(popover).toHaveCSS('background-color','oklch(0.8 0.04 140)');
   await page.keyboard.press('Escape');
  }
  await page.getByRole('button',{name:'Harness mode: dark'}).click();
 }
 results.push({scenario:'edited portal tokens in default/ocean × light/dark'});
 await category.selectOption('feedback');
 await sample('sonner').getByRole('button',{name:'成功通知'}).click();
 await page.getByRole('button',{name:'撤销',exact:true}).click();
 await expect(sample('sonner')).toContainText('已撤销');
 await sample('skeleton').getByRole('button',{name:'完成加载'}).click();
 await expect(sample('skeleton')).toContainText('主题样本已加载');
 await sample('spinner').getByRole('button',{name:'停止等待'}).click();
 await expect(sample('spinner')).toContainText('处理完成');
 results.push({scenario:'Sonner action, skeleton completion and spinner visibility'});
 await category.selectOption('all');
 const geometry=[];
 for(const viewport of [{width:390,height:700},{width:1000,height:480}]){
  await page.setViewportSize(viewport);
  const size=await page.evaluate(()=>({viewport:innerWidth,scroll:document.documentElement.scrollWidth}));
  assert.ok(size.scroll<=size.viewport,`horizontal overflow ${JSON.stringify(size)}`);
  geometry.push({...viewport,...size});
 }
 results.push({scenario:'narrow and short viewport overflow',geometry});
 assert.deepEqual(external,[]);
 assert.deepEqual(errors,[]);
 results.push({scenario:'no runtime errors or external requests'});
 console.log(JSON.stringify({results,errors},null,2));

} finally {
 await browser.close();
 await server?.close();
}
