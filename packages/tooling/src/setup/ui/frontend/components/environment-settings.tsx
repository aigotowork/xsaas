/** @aiPurpose Provide a compact local configuration drawer with deliberate single-secret disclosure. */
import { useEffect, useRef, useState, type RefObject } from "react";
import { Alert, Button, Collapse, Descriptions, Drawer, Empty, Form, Input, List, Modal, Select, Skeleton, Space, Tabs, Tag, Tooltip, Typography, type InputRef } from "antd";
import { Eye, EyeOff, Pencil, Settings2 } from "lucide-react";
import { Controller, useForm, type ControllerRenderProps, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { setupSettingsUpdateSchema, type SetupSettingsUpdateInput } from "@xsaas/saas-server/contracts/schemas/setup-settings.schema.ts";
import { SETTING_VALUE_LIMIT, type EnvironmentSetting, type EnvironmentSettingsSnapshot } from "../../settings-contracts.ts";
import { wizardRequest } from "../state.ts";
import { describeEnvironmentSetting, getEnvironmentSettingsCopy } from "./environment-settings-copy.ts";
import "./environment-settings.scss";

const REVEAL_LIFETIME_MS = 30_000;

/** @aiPurpose Edit supported local configuration inside the setup workspace. @aiUsage The host gates all requests, excludes active commands and invalidates plans on save. onSaved refreshes surrounding diagnostics; closing unmounts all secret drafts. */
export function EnvironmentSettings({ open, onClose, onClosed, locale, busy = false, onSaved }: EnvironmentSettingsProps) {
  const copy = getEnvironmentSettingsCopy(locale);
  return (
    <Drawer open={open} onClose={onClose} afterOpenChange={(visible) => {
      if (!visible) {
        onClosed?.();
      }
    }} title={<Space><Settings2 aria-hidden /><Typography.Text>{copy.title}</Typography.Text></Space>} width="var(--setup-guide-width)" rootClassName="environment-settings-drawer" destroyOnHidden>
      {open && <SettingsWorkspace locale={locale} busy={busy} onSaved={onSaved} />}
    </Drawer>
  );
}

function SettingsWorkspace({ locale, busy, onSaved }: Pick<EnvironmentSettingsProps, "locale" | "onSaved"> & { busy: boolean }) {
  const copy = getEnvironmentSettingsCopy(locale);
  const [snapshot, setSnapshot] = useState<EnvironmentSettingsSnapshot>();
  const [error, setError] = useState<string>();
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("setup");
  const [selected, setSelected] = useState<string>();
  const [editorOpen, setEditorOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const searchInput = useRef<InputRef>(null);
  useEffect(() => {
    const controller = new AbortController();
    void wizardRequest<EnvironmentSettingsSnapshot>({ path: "/api/settings", signal: controller.signal })
      .then(setSnapshot)
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) {
          setError(requestError(failure));
        }
      });
    return () => controller.abort();
  }, []);
  function didSave(next: EnvironmentSettingsSnapshot) {
    setSnapshot(next);
    closeEditor();
    setSaved(true);
    onSaved?.();
  }
  function closeEditor() {
    setEditorOpen(false);
  }
  function finishEditorClose() {
    setSelected(undefined);
    // Restore focus after rc-dialog finishes closing and releases its focus trap.
    requestAnimationFrame(() => searchInput.current?.focus({ preventScroll: true }));
  }
  function openEditor(name: string) {
    setSelected(name);
    setEditorOpen(true);
  }
  const activeSetting = snapshot?.settings.find((setting) => setting.name === selected);
  return (
    <Space direction="vertical" className="environment-settings-workspace" size="middle">
      <Alert type="info" message={copy.localOnly} description={copy.precedence} showIcon />
      {saved && <Alert type="success" message={copy.saved} showIcon closable onClose={() => setSaved(false)} />}
      {error && <Alert type="error" message={errorMessage({ error, locale })} showIcon />}
      {snapshot ? <SettingsCatalog snapshot={snapshot} locale={locale} query={query} group={group} searchInput={searchInput} onQueryChange={setQuery} onGroupChange={setGroup} onEdit={openEditor} /> : !error && <Skeleton active />}
      {activeSetting && <SettingEditor key={activeSetting.name} open={editorOpen} setting={activeSetting} locale={locale} busy={busy} onClose={closeEditor} onClosed={finishEditorClose} onSaved={didSave} />}
    </Space>
  );
}

function SettingsCatalog({ snapshot, locale, query, group, searchInput, onQueryChange, onGroupChange, onEdit }: {
  snapshot: EnvironmentSettingsSnapshot;
  locale: SettingsLocale;
  query: string;
  group: string;
  searchInput: RefObject<InputRef | null>;
  onQueryChange: (query: string) => void;
  onGroupChange: (group: string) => void;
  onEdit: (name: string) => void;
}) {
  const copy = getEnvironmentSettingsCopy(locale);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const settings = snapshot.settings.filter((setting) => `${setting.name} ${describeEnvironmentSetting({ name: setting.name, locale })} ${groupName({ group: setting.group, locale })}`.toLocaleLowerCase().includes(normalizedQuery));
  const groups = [...new Set(settings.map((setting) => setting.group))];
  const activeGroup = groups.includes(group) ? group : groups[0];
  return <>
    <Descriptions size="small" column={1} items={Object.entries({ origin: copy.origin, repository: copy.repository, accountId: copy.accountId, zoneId: copy.zoneId }).map(([key, label]) => ({ key, label, children: <Typography.Text className="environment-settings-value">{snapshot.scope[key as keyof EnvironmentSettingsSnapshot["scope"]] ?? copy.noScope}</Typography.Text> }))} />
    <Input.Search ref={searchInput} aria-label={copy.search} placeholder={copy.search} value={query} onChange={(event) => onQueryChange(event.target.value)} allowClear maxLength={SETTING_VALUE_LIMIT} />
    {groups.length ? <Tabs activeKey={activeGroup} onChange={onGroupChange} size="small" items={groups.map((key) => ({ key, label: groupName({ group: key, locale }), children: <SettingsGroup group={key} settings={settings} locale={locale} onEdit={onEdit} /> }))} /> : <Empty description={copy.empty} />}
  </>;
}

function SettingsGroup({ group, settings, locale, onEdit }: { group: string; settings: EnvironmentSetting[]; locale: SettingsLocale; onEdit: (name: string) => void }) {
  const copy = getEnvironmentSettingsCopy(locale);
  return <>
    {group === "proxy" && <Collapse size="small" items={[{ key: "proxy-help", label: copy.proxyHelpTitle, children: copy.proxyHelp }]} />}
    <List size="small" dataSource={settings.filter((setting) => setting.group === group)} renderItem={(setting) => <List.Item actions={[
      <Tooltip key="edit" title={copy.edit}><Button aria-label={`${copy.edit} ${setting.name}`} icon={<Pencil aria-hidden />} onClick={() => onEdit(setting.name)} /></Tooltip>,
    ]}>
      <List.Item.Meta title={<Typography.Text code className="environment-settings-name">{setting.name}</Typography.Text>} description={<Space direction="vertical" size="small">
        <Typography.Text>{describeEnvironmentSetting({ name: setting.name, locale })}</Typography.Text>
        <Space wrap size="small"><Tag color={setting.present ? "success" : "default"}>{setting.present ? copy.configured : copy.absent}</Tag><Tag color={setting.source === "process" ? "warning" : "default"}>{copy.source[setting.source]}</Tag>{!setting.editable && <Tag>{copy.readOnly}</Tag>}</Space>
        {!setting.sensitive && setting.value !== undefined && <Typography.Text className="environment-settings-value">{setting.value || copy.absent}</Typography.Text>}
      </Space>} />
    </List.Item>} />
  </>;
}

function SettingEditor({ open, setting, locale, busy, onClose, onClosed, onSaved }: SettingEditorProps) {
  const copy = getEnvironmentSettingsCopy(locale);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const [revealed, setRevealed] = useState<string>();
  const [revealing, setRevealing] = useState(false);
  const form = useForm<SetupSettingsUpdateInput>({
    resolver: zodResolver(setupSettingsUpdateSchema),
    defaultValues: { updates: [{ name: setting.name, operation: "replace", value: setting.localValue ?? setting.value ?? "" }] },
  });
  useEffect(() => {
    const timer = setTimeout(() => setRevealed(undefined), REVEAL_LIFETIME_MS);
    return () => clearTimeout(timer);
  }, [revealed]);
  async function save(body: SetupSettingsUpdateInput) {
    if (busy || pending) {
      return;
    }
    setPending(true);
    setError(undefined);
    setRevealed(undefined);
    try {
      const next = await wizardRequest<EnvironmentSettingsSnapshot>({ path: "/api/settings", body });
      onSaved(next);
    } catch (failure) {
      setError(requestError(failure));
    } finally {
      setPending(false);
    }
  }
  async function reveal() {
    setRevealing(true);
    setError(undefined);
    try {
      const result = await wizardRequest<{ name: string; value: string }>({ path: "/api/settings/reveal", body: { name: setting.name } });
      setRevealed(result.value);
    } catch (failure) {
      setError(requestError(failure));
    } finally {
      setRevealing(false);
    }
  }
  const readOnly = !setting.editable || busy;
  return (
    <Modal open={open} onCancel={onClose} afterClose={onClosed} focusTriggerAfterClose={false} title={<Typography.Text className="environment-settings-name">{setting.name}</Typography.Text>} width="var(--setup-prose-width)" footer={null} destroyOnHidden>
      <Space direction="vertical" className="environment-settings-editor" size="middle">
        <Typography.Text>{describeEnvironmentSetting({ name: setting.name, locale })}</Typography.Text>
        <SettingDetails setting={setting} locale={locale} />
        {setting.group === "proxy" && <Collapse size="small" items={[{ key: "proxy-help", label: copy.proxyHelpTitle, children: copy.proxyHelp }]} />}
        {setting.sensitive && <SettingDisclosure setting={setting} locale={locale} revealed={revealed} revealing={revealing} onReveal={() => { void reveal(); }} onHide={() => setRevealed(undefined)} />}
        {error && <Alert type="error" message={errorMessage({ error, locale })} showIcon />}
        <SettingUpdateForm
          form={form} setting={setting} copy={copy} readOnly={readOnly}
          pending={pending} revealing={revealing} onSave={save} onClose={onClose}
        />
        <Typography.Text type="secondary">{copy.clearNote}</Typography.Text>
      </Space>
    </Modal>
  );
}

function SettingUpdateForm({ form, setting, copy, readOnly, pending, revealing, onSave, onClose }: {
  form: UseFormReturn<SetupSettingsUpdateInput>;
  setting: EnvironmentSetting;
  copy: ReturnType<typeof getEnvironmentSettingsCopy>;
  readOnly: boolean;
  pending: boolean;
  revealing: boolean;
  onSave: (body: SetupSettingsUpdateInput) => Promise<void>;
  onClose: () => void;
}) {
  return (
    <Form layout="vertical" onFinish={() => { void form.handleSubmit(onSave)(); }}>
      <Form.Item label={copy.replace} validateStatus={form.formState.errors.updates ? "error" : undefined} help={form.formState.errors.updates ? copy.errors["settings-invalid-input"] : undefined}>
        <Controller control={form.control} name="updates.0.value" render={({ field }) => <SettingValueInput setting={setting} field={field} disabled={readOnly || pending} copy={copy} />} />
      </Form.Item>
      <Space wrap>
        <Button type="primary" htmlType="submit" loading={pending} disabled={readOnly || revealing}>{copy.save}</Button>
        <Button danger disabled={readOnly || pending || revealing || !setting.localPresent} onClick={() => { void onSave({ updates: [{ name: setting.name, operation: "clear" }] }); }}>{copy.clear}</Button>
        <Button onClick={onClose}>{copy.close}</Button>
      </Space>
    </Form>
  );
}

function SettingDetails({ setting, locale }: { setting: EnvironmentSetting; locale: SettingsLocale }) {
  const copy = getEnvironmentSettingsCopy(locale);
  return (
    <Descriptions size="small" column={1} items={[
      { key: "effective", label: copy.effective, children: <Typography.Text className="environment-settings-value">{setting.sensitive ? setting.present ? copy.masked : copy.absent : setting.value || copy.absent}</Typography.Text> },
      { key: "local", label: copy.localPresence, children: setting.localPresent ? copy.configured : copy.absent },
      { key: "source", label: copy.sourceLabel, children: setting.source === "process" ? copy.inherited : copy.source[setting.source] },
      { key: "destinations", label: copy.destinations, children: setting.destinations.map((destination) => copy.destination[destination]).join(", ") },
      { key: "activation", label: copy.activation, children: copy.activations[setting.activation] },
      { key: "sync", label: copy.sync, children: setting.activation === "local" ? copy.activations.local : setting.setupSync ? copy.automatic : copy.manual },
    ]} />
  );
}

function SettingDisclosure({ setting, locale, revealed, revealing, onReveal, onHide }: {
  setting: EnvironmentSetting;
  locale: SettingsLocale;
  revealed?: string;
  revealing: boolean;
  onReveal: () => void;
  onHide: () => void;
}) {
  const copy = getEnvironmentSettingsCopy(locale);
  return <>
    <Typography.Text type="secondary">{copy.secretNote}</Typography.Text>
    <Space direction="vertical" className="environment-settings-editor">
      <Button icon={revealed === undefined ? <Eye aria-hidden /> : <EyeOff aria-hidden />} disabled={!setting.localPresent} loading={revealing} onClick={() => {
        if (revealed === undefined) {
          onReveal();
        } else {
          onHide();
        }
      }}>{revealed === undefined ? copy.reveal : copy.hide}</Button>
      {revealed !== undefined && <Input.TextArea aria-label={copy.reveal} value={revealed} readOnly autoSize autoComplete="off" spellCheck={false} />}
    </Space>
  </>;
}

function SettingValueInput({ setting, field, disabled, copy }: { setting: EnvironmentSetting; field: ControllerRenderProps<SetupSettingsUpdateInput, "updates.0.value">; disabled: boolean; copy: ReturnType<typeof getEnvironmentSettingsCopy> }) {
  if (setting.validation === "boolean") {
    return <Select {...field} aria-label={copy.replace} disabled={disabled} options={[{ value: "true", label: "true" }, { value: "false", label: "false" }]} />;
  }
  if (setting.sensitive) {
    return <Input.Password {...field} aria-label={copy.replace} autoComplete="new-password" maxLength={SETTING_VALUE_LIMIT} disabled={disabled} />;
  }
  return <Input.TextArea {...field} aria-label={copy.replace} autoComplete="off" maxLength={SETTING_VALUE_LIMIT} autoSize disabled={disabled} />;
}

function requestError(failure: unknown): string {
  return failure instanceof Error ? failure.message : "request-failed";
}

function errorMessage({ error, locale }: { error: string; locale: SettingsLocale }): string {
  const errors = getEnvironmentSettingsCopy(locale).errors;
  return errors[error as keyof typeof errors] ?? errors["request-failed"];
}

function groupName({ group, locale }: { group: string; locale: SettingsLocale }): string {
  const groups = getEnvironmentSettingsCopy(locale).groups;
  return groups[group as keyof typeof groups] ?? group;
}

type SettingsLocale = "en" | "zh" | "es";
interface EnvironmentSettingsProps {
  open: boolean;
  onClose: () => void;
  onClosed?: () => void;
  locale: SettingsLocale;
  busy?: boolean;
  onSaved?: () => void;
}
interface SettingEditorProps {
  open: boolean;
  setting: EnvironmentSetting;
  locale: SettingsLocale;
  busy: boolean;
  onClose: () => void;
  onClosed: () => void;
  onSaved: (snapshot: EnvironmentSettingsSnapshot) => void;
}
