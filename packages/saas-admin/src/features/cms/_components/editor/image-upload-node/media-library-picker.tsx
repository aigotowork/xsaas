/** @aiPurpose Search and select CMS media while preserving the existing picker callback. */
"use client"
import { clientAdminEditorMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, App, Button, Card, Empty, Input, Skeleton, Space, Typography } from "antd";
import { useEffect, useState } from "react";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";

import { SearchIcon as Search } from "@xsaas/ui/assets/families/icons/actions.ts";
import { MediaIcon as ImageIcon } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { listCmsMediaForPickerAction } from "@xsaas/app/generated/browser/cms.ts";
import { CMS_IMAGES_API_ROUTE, SEARCH_QUERY_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import "./image-upload-node.scss"

const PAGE_SIZE = 20
const SEARCH_DELAY_MS = 300

/** @aiPurpose Provide MediaLibraryPicker through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
export function MediaLibraryPicker({ onSelect, onCancel }: MediaLibraryPickerProps) {
  const t = useMessages(clientAdminEditorMessages)
  const { message } = App.useApp()
  const [search, setSearch] = useState("")
  const [query, setQuery] = useState({ page: 1, search: "" })
  const [media, setMedia] = useState<MediaLibraryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [failure, setFailure] = useState<string | null>(null)
  const { executeAsync } = useAction(listCmsMediaForPickerAction)
  const waitingForSearch = search !== query.search
  const loadErrorMessage = t.errorLoadMedia()

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery((current) => current.search === search ? current : { page: 1, search })
    }, SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [search])

  useEffect(() => {
    let active = true
    setLoading(true)
    setFailure(null)
    void executeAsync({ page: query.page, limit: PAGE_SIZE, search: query.search || undefined }).then((result) => {
      if (!active) {
        return
      }
      if (result?.data) {
        setMedia(result.data.media)
      } else {
        const description = result?.serverError?.message || loadErrorMessage
        setFailure(description)
        void message.error(description)
      }
    }).catch(() => {
      if (active) {
        setFailure(loadErrorMessage)
        void message.error(loadErrorMessage)
      }
    }).finally(() => {
      if (active) {
        setLoading(false)
      }
    })
    return () => {
      active = false
    }
  }, [executeAsync, query, message, loadErrorMessage])

  function handleSelect(item: MediaLibraryItem) {
    onSelect(`${CMS_IMAGES_API_ROUTE}/${item.bucketKey}`, item.alt || undefined, item.width || undefined, item.height || undefined)
  }

  return (
    <Space direction="vertical" size="middle" style={{ width: "100%" }}>
      <Input allowClear prefix={<Search size={16} />} placeholder={t.searchMedia()} aria-label={t.searchMedia()}
        maxLength={SEARCH_QUERY_MAX_LENGTH} value={search} onChange={(event) => setSearch(event.target.value)} />
      {failure ? <Alert type="error" showIcon message={failure} action={<Button htmlType="button" size="small" onClick={() => setQuery({ ...query })}>{t.retryLoadMedia()}</Button>} /> :
        <MediaLibraryResults media={media} loading={loading || waitingForSearch} search={query.search} onSelect={handleSelect} />}
      <Space wrap style={{ justifyContent: "space-between", width: "100%" }}>
        <Space wrap>
          <Button htmlType="button" disabled={query.page === 1 || loading || waitingForSearch} onClick={() => setQuery({ ...query, page: query.page - 1 })}>{t.previous()}</Button>
          <Typography.Text>{t.page( { page: query.page })}</Typography.Text>
          <Button htmlType="button" disabled={media.length < PAGE_SIZE || loading || waitingForSearch || Boolean(failure)} onClick={() => setQuery({ ...query, page: query.page + 1 })}>{t.next()}</Button>
        </Space>
        <Button htmlType="button" onClick={onCancel}>{t.cancel()}</Button>
      </Space>
    </Space>
  )
}

function MediaLibraryResults({ media, loading, search, onSelect }: MediaLibraryResultsProps) {
  const t = useMessages(clientAdminEditorMessages)
  return <>
    <div className="tiptap-media-library-grid" aria-busy={loading}>
      {loading ? Array.from({ length: 8 }, (_, index) => <Card key={index} size="small"><Skeleton active paragraph={{ rows: 2 }} /></Card>) :
        media.map((item) => <MediaLibraryItemCard key={item.id} item={item} onSelect={onSelect} />)}
    </div>
    {!loading && media.length === 0 && <Empty description={search ? t.noMatchingMedia() : t.noMedia()} />}
  </>
}

function MediaLibraryItemCard({ item, onSelect }: MediaLibraryItemCardProps) {
  return <Card size="small" hoverable>
    <Button htmlType="button" type="text" block title={item.fileName} aria-label={item.fileName} onClick={() => onSelect(item)}
      style={{ padding: 0, height: "auto", display: "flex", flexDirection: "column", alignItems: "stretch" }}>
      {item.mimeType.startsWith("image/") ? <img src={`${CMS_IMAGES_API_ROUTE}/${item.bucketKey}`} alt={item.alt || item.fileName} width={item.width || 200}
        height={item.height || 200} className="tiptap-media-library-preview" /> : <ImageIcon aria-hidden size={40} />}
      <Typography.Text ellipsis>{item.fileName}</Typography.Text>
      {item.width && item.height && <Typography.Text type="secondary">{item.width} × {item.height}</Typography.Text>}
    </Button>
  </Card>
}

interface MediaLibraryItemCardProps {
  item: MediaLibraryItem
  onSelect: (item: MediaLibraryItem) => void
}

interface MediaLibraryResultsProps {
  media: MediaLibraryItem[]
  loading: boolean
  search: string
  onSelect: (item: MediaLibraryItem) => void
}

interface MediaLibraryPickerProps {
  onSelect: (url: string, alt?: string, width?: number, height?: number) => void
  onCancel: () => void
}

interface MediaLibraryItem {
  id: string
  bucketKey: string
  fileName: string
  mimeType: string
  alt: string | null
  width: number | null
  height: number | null
}
