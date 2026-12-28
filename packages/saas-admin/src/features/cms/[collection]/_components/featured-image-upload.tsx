/** @aiPurpose Select and upload a CMS featured image with Ant Design while keeping the media action contracts. */
"use client";
import { clientAdminCmsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useMessages } from "@xsaas/i18n/client.ts";
import { useState } from "react";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { Alert, App, Button, Empty, Image, Modal, Space, Upload } from "antd";
import { uploadImageAction, getCmsMediaByBucketKeyAction } from "@xsaas/app/generated/browser/cms.ts";

import { MediaLibraryPicker } from "@xsaas/saas-admin/features/cms/_components/editor/image-upload-node/media-library-picker.tsx";
import { CMS_IMAGES_API_ROUTE, CMS_IMAGE_MAX_FILE_SIZE } from "@xsaas/app/config/constants.ts";

/** @aiPurpose Select and upload a CMS featured image with Ant Design while keeping the media action contracts. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function FeaturedImageUpload({ collection, value, featuredImage, featuredImageUrl, onChange, disabled = false }: FeaturedImageUploadProps) {
  const t = useMessages(clientAdminCmsMessages);
  const { message } = App.useApp();
  const [selected, setSelected] = useState<{ id: string; url: string; alt?: string } | null>(null);
  const [showMediaLibrary, setShowMediaLibrary] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The controlled media ID also follows form reset after a successful write or restored version.
  const previewUrl = value ? selected && selected.id === value ? selected.url : featuredImageUrl : null;
  const previewAlt = selected && selected.id === value ? selected.alt : featuredImage?.alt;

  const { execute: uploadImage, isExecuting } = useAction(uploadImageAction, {
    onError: () => {
      setError(t.imageUploadError());
      void message.error(t.imageUploadError());
    },
    onSuccess: ({ data }) => {
      if (data.mediaId && data.url) {
        setSelected({ id: data.mediaId, url: data.url });
        onChange(data.mediaId);
        setError(null);
        void message.success(t.imageUploaded());
      }
    },
  });

  const { execute: getMediaByBucketKey, isExecuting: isLoadingMedia } = useAction(getCmsMediaByBucketKeyAction, {
    onError: () => {
      setError(t.mediaLoadError());
      void message.error(t.mediaLoadError());
    },
    onSuccess: ({ data }) => {
      const media = data?.[0];
      if (!media) {
        setError(t.mediaNotFound());
        void message.error(t.mediaNotFound());
        return;
      }
      setSelected({ id: media.id, url: `${CMS_IMAGES_API_ROUTE}/${media.bucketKey}`, alt: media.alt ?? undefined });
      onChange(media.id);
      setError(null);
      setShowMediaLibrary(false);
      void message.success(t.featuredImageSelected());
    },
  });

  const busy = disabled || isExecuting || isLoadingMedia;
  function handleFile(file: File) {
    if (!file.type.startsWith("image/")) {
      setError(t.selectImageFile());
      return Upload.LIST_IGNORE;
    }
    if (file.size > CMS_IMAGE_MAX_FILE_SIZE) {
      setError(t.imageSizeError());
      return Upload.LIST_IGNORE;
    }
    setError(null);
    uploadImage({ file, collection });
    return Upload.LIST_IGNORE;
  }

  function handleMediaLibrarySelect(url: string) {
    if (busy) {
      return;
    }
    const prefix = `${CMS_IMAGES_API_ROUTE}/`;
    if (!url.startsWith(prefix)) {
      setError(t.mediaNotFound());
      return;
    }
    setError(null);
    getMediaByBucketKey({ bucketKey: url.slice(prefix.length) });
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {error && <Alert type="error" showIcon message={error} />}
      {previewUrl ? <Image src={previewUrl} alt={previewAlt || t.featuredImageAlt()} width="100%" style={{ maxHeight: 220, objectFit: "cover" }} /> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t.uploadFeaturedImage()} />}
      <Space wrap>
        <Upload accept="image/*" showUploadList={false} beforeUpload={handleFile} disabled={busy}>
          <Button loading={isExecuting} disabled={busy}>{previewUrl ? t.uploadNewImage() : t.uploadFeaturedImage()}</Button>
        </Upload>
        <Button onClick={() => { setError(null); setShowMediaLibrary(true); }} disabled={busy} loading={isLoadingMedia}>{t.chooseMediaLibrary()}</Button>
        {value && <Button danger onClick={() => { onChange(null); setSelected(null); setError(null); }} disabled={busy}>{t.removeImage()}</Button>}
      </Space>
      <span>{t.imageUploadHelp()}</span>
      <Modal open={showMediaLibrary} onCancel={() => setShowMediaLibrary(false)} title={t.selectFeaturedImage()} footer={null} width={960} destroyOnHidden maskClosable={!isLoadingMedia} closable={!isLoadingMedia}>
        <p>{t.selectFeaturedImageHelp()}</p>
        {error && <Alert type="error" showIcon message={error} />}
        <MediaLibraryPicker onSelect={handleMediaLibrarySelect} onCancel={() => setShowMediaLibrary(false)} />
      </Modal>
    </div>
  );
}

interface FeaturedImageUploadProps {
  collection: string;
  value?: string | null;
  featuredImage?: {
    id: string;
    fileName: string;
    bucketKey: string;
    alt: string | null;
    width: number | null;
    height: number | null;
  } | null;
  featuredImageUrl?: string | null;
  onChange: (mediaId: string | null) => void;
  disabled?: boolean;
}
