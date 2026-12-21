import * as React from "react";
import { AccessibilityInfo, ScrollView, View } from "react-native";

import { Sheet, SheetFooter, SheetHeader } from "@/components/layout/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { Textarea } from "@/components/ui/textarea";
import {
  AiProviderPickerList,
  type AiProviderSelection,
  getProviderSelection,
} from "@/features/ai/components/ai-provider-picker-list";
import { resolveProviderRequest } from "@/features/ai/lib/resolve-provider-request";
import { useAiProviderCatalogQuery, useMyAiProvidersQuery } from "@/features/ai/queries";
import {
  FolderPickerList,
  type FolderPickerSelection,
} from "@/features/folders/components/folder-picker-list";
import { VisibilityField } from "@/features/folders/components/visibility-field";
import { useFoldersQuery } from "@/features/folders/queries";
import { cn } from "@/lib/utils";
import { useDisplaySettings } from "@/stores/display-settings";
import { useToastStore } from "@/stores/toast-store";

import { type LinkEditRequest, useLinkEdit } from "../hooks/use-link-edit";
import { getAiFailureReasonCopy } from "../lib/ai-failure-reason";
import type { LinkDetail } from "../types";
import { type LinkCreateProviderState, LinkFormBottomBar } from "./link-create-bottom-bar";
import {
  LinkFolderField,
  LinkFormField,
  LinkTitleInput,
  TITLE_MAX_LENGTH,
  URL_PLACEHOLDER,
  URL_REQUIRED_ERROR,
} from "./link-form-fields";
import { UnsavedChangesDialog } from "./unsaved-changes-dialog";

import { CircleAlert } from "lucide-react-native/icons";

const EDIT_TITLE = "링크 수정";
const SUMMARY_PLACEHOLDER = "AI 정리하면 AI가 정리해준 요약이 들어가요";
const TEXTAREA_MIN_HEIGHT = 64;
const TEXTAREA_VERTICAL_PADDING_AND_BORDER = 18;
const FAILED_PROVIDER_NOTICE = "최근 정리 실패했던 모델이 선택됐어요";
const FAILED_PROVIDER_NOTICE_CLEARED = "최근 정리 실패했던 모델 안내가 사라졌어요.";
const isWeb = process.env.EXPO_OS === "web";

type LinkEditFormProps = {
  detail: LinkDetail;
  mode: "wide" | "mobile";
  triggerRef: React.RefObject<View | null>;
  onClose: () => void;
};

function LinkEditTextarea({
  isMobile,
  ...props
}: React.ComponentProps<typeof Textarea> & { isMobile: boolean }) {
  const [nativeHeight, setNativeHeight] = React.useState<number>();

  return (
    <Textarea
      className={cn(
        "rounded-xl px-3.5 shadow-none web:resize-none web:[field-sizing:content] web:[overflow-wrap:anywhere]",
        isMobile ? "text-base" : "text-sm",
      )}
      numberOfLines={isWeb ? 2 : 0}
      scrollEnabled={!isWeb}
      style={nativeHeight === undefined ? undefined : { height: nativeHeight }}
      onContentSizeChange={
        isWeb
          ? undefined
          : ({ nativeEvent }) => {
              setNativeHeight(
                Math.max(
                  TEXTAREA_MIN_HEIGHT,
                  Math.ceil(nativeEvent.contentSize.height) + TEXTAREA_VERTICAL_PADDING_AND_BORDER,
                ),
              );
            }
      }
      {...props}
    />
  );
}

function LinkAiFailureNotice({ children, className }: { children: string; className?: string }) {
  return (
    <View className={cn("flex-row items-start gap-2", className)}>
      <Icon
        aria-hidden
        as={CircleAlert}
        className="mt-0.5 size-4 shrink-0 text-destructive"
        importantForAccessibility="no"
      />
      <Text className="shrink text-sm leading-5 text-destructive">{children}</Text>
    </View>
  );
}

function LinkEditForm({ detail, mode, onClose, triggerRef }: LinkEditFormProps) {
  const isMobile = mode === "mobile";
  const [url, setUrl] = React.useState(detail.url);
  const [title, setTitle] = React.useState(detail.title);
  const titleRef = React.useRef(title);
  const [summary, setSummary] = React.useState(detail.summary ?? "");
  const [folder, setFolder] = React.useState<FolderPickerSelection>({
    id: detail.folderId ?? null,
    emoji: detail.folderEmoji,
    label: detail.folderName ?? "없음",
  });
  const [privacy, setPrivacy] = React.useState<boolean>();
  const [picker, setPicker] = React.useState<"folder" | "provider" | null>(null);
  const [isCloseConfirmOpen, setIsCloseConfirmOpen] = React.useState(false);
  const [urlError, setUrlError] = React.useState<string>();
  const [providerSelection, setProviderSelection] = React.useState<AiProviderSelection>();
  const [generateAction, setGenerateAction] = React.useState(false);
  const [providerAnnouncement, setProviderAnnouncement] = React.useState("");
  const foldersQuery = useFoldersQuery({ size: 15 });
  const showToast = useToastStore((state) => state.showToast);
  const defaultProvider = useDisplaySettings((state) => state.ai.defaultProvider);
  const { data: catalog, isLoading: isCatalogLoading } = useAiProviderCatalogQuery();
  const { data: myProviders } = useMyAiProvidersQuery();
  const { pendingRequest, savedFields, submit } = useLinkEdit(detail);
  const isSaving = pendingRequest != null;

  const defaultCatalogProvider =
    catalog?.find((option) => option.providerId === defaultProvider.id) ?? catalog?.[0];
  const defaultProviderId = defaultCatalogProvider?.providerId ?? null;
  const selectedProvider =
    providerSelection ??
    (defaultCatalogProvider ? getProviderSelection(defaultCatalogProvider) : null);
  const provider: LinkCreateProviderState = isCatalogLoading
    ? { status: "loading" }
    : selectedProvider
      ? {
          status: "ready",
          selection: selectedProvider,
          isDefault: selectedProvider.providerId === defaultProviderId,
        }
      : { status: "empty" };
  const failedProviderId = detail.status === "F" ? detail.aiFailure?.providerId : null;
  const showFailedProvider =
    failedProviderId != null &&
    provider.status === "ready" &&
    provider.selection.providerId === failedProviderId;

  React.useEffect(() => {
    if (process.env.EXPO_OS === "ios" && providerAnnouncement) {
      AccessibilityInfo.announceForAccessibilityWithOptions(providerAnnouncement, { queue: true });
    }
  }, [providerAnnouncement]);

  const currentFolder = foldersQuery.data?.contents.find((item) => item.id === folder.id);
  const folderIsPublic = currentFolder?.isPublic ?? folder.isPublic;
  const isPublic = folderIsPublic === true && (privacy ?? detail.isPublic);
  const isDirty =
    url.trim() !== savedFields.url ||
    title.trim() !== savedFields.title ||
    (summary.trim() || null) !== savedFields.summary ||
    folder.id !== savedFields.folderId ||
    (privacy !== undefined && privacy !== detail.isPublic);

  const handleClose = React.useCallback(() => {
    onClose();
    requestAnimationFrame(() => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      if (isWeb) {
        trigger.focus();
      } else {
        AccessibilityInfo.sendAccessibilityEvent(trigger, "focus");
      }
    });
  }, [onClose, triggerRef]);

  const requestClose = React.useCallback(() => {
    if (isSaving) return false;
    if (isDirty) {
      setIsCloseConfirmOpen(true);
      return false;
    }
    return true;
  }, [isDirty, isSaving]);

  const handleOpenChange = (open: boolean) => {
    if (!open && (isMobile || requestClose())) handleClose();
  };

  React.useEffect(() => {
    if (!isWeb || !isMobile || isCloseConfirmOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      if (requestClose()) handleClose();
    };
    document.addEventListener("keydown", handleEscape, true);
    return () => document.removeEventListener("keydown", handleEscape, true);
  }, [handleClose, isCloseConfirmOpen, isMobile, requestClose]);

  const handleFolderSelect = (selection: FolderPickerSelection) => {
    setFolder(selection);
    if (!selection.isPublic) setPrivacy(undefined);
    setPicker(null);
  };

  const handleProviderSelect = (selection: AiProviderSelection) => {
    const matchesFailedProvider = selection.providerId === failedProviderId;
    if (matchesFailedProvider !== showFailedProvider) {
      setProviderAnnouncement(
        matchesFailedProvider ? FAILED_PROVIDER_NOTICE : FAILED_PROVIDER_NOTICE_CLEARED,
      );
    }
    setProviderSelection(selection);
    setPicker(null);
  };

  const handleSubmit = async (request: LinkEditRequest) => {
    if (isSaving || (request === "ai" && detail.status === "G")) return;
    setIsCloseConfirmOpen(false);
    const trimmedTitle = titleRef.current.trim();
    if (!trimmedTitle || trimmedTitle.length > TITLE_MAX_LENGTH) {
      showToast({
        title: trimmedTitle
          ? `제목은 ${TITLE_MAX_LENGTH}자 이내로 입력해주세요.`
          : "제목을 입력해주세요.",
        variant: "info",
        sourceKey: "link-detail-edit",
      });
      return;
    }
    if (!url.trim()) {
      setUrlError(URL_REQUIRED_ERROR);
      return;
    }

    let aiOptions;
    if (request === "ai") {
      const providerId = provider.status === "ready" ? provider.selection.providerId : null;
      const target = resolveProviderRequest(
        myProviders?.filter((item) => item.providerId === providerId),
        providerId,
      );
      if (!target) {
        showToast({
          description: "사용할 AI 제공자를 먼저 선택해주세요.",
          sourceKey: "link-create-ai-model",
          title: "AI 제공자가 필요해요",
          variant: "info",
        });
        return;
      }
      aiOptions = { ...target, generateAction };
    }

    const shouldClose = await submit(
      {
        url: url.trim(),
        title: trimmedTitle,
        summary: summary.trim() || null,
        folderId: folder.id,
      },
      folder,
      folderIsPublic ? privacy : undefined,
      aiOptions,
    );
    if (shouldClose) {
      handleClose();
      if (request === "save") {
        showToast({ title: "수정했어요.", variant: "success", sourceKey: "link-detail-edit" });
      }
    }
  };
  const handleSave = () => handleSubmit("save");

  const fields = (
    <View
      className="gap-3.5"
      testID="link-edit-fields"
    >
      {detail.status === "F" ? (
        <LinkAiFailureNotice>
          {`AI 정리에 실패했어요. ${getAiFailureReasonCopy(detail.aiFailure?.reason ?? "LEGACY")}`}
        </LinkAiFailureNotice>
      ) : null}
      <LinkFormField
        error={urlError}
        label="URL"
      >
        <LinkEditTextarea
          accessibilityLabel="URL"
          aria-invalid={Boolean(urlError)}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!isSaving}
          isMobile={isMobile}
          keyboardType="url"
          placeholder={URL_PLACEHOLDER}
          submitBehavior="blurAndSubmit"
          value={url}
          onChangeText={(value) => {
            setUrl(value);
            setUrlError(undefined);
          }}
        />
      </LinkFormField>
      <LinkFormField label="제목">
        <LinkTitleInput
          className="shadow-none"
          editable={!isSaving}
          isMobile={isMobile}
          value={title}
          onChangeText={(value) => {
            titleRef.current = value;
            setTitle(value);
          }}
        />
      </LinkFormField>
      <LinkFormField label="한 줄 요약">
        <LinkEditTextarea
          accessibilityLabel="한 줄 요약"
          editable={!isSaving}
          isMobile={isMobile}
          placeholder={SUMMARY_PLACEHOLDER}
          value={summary}
          onChangeText={setSummary}
        />
      </LinkFormField>
      <LinkFolderField
        disabled={isSaving}
        isMobile={isMobile}
        label={folder.emoji ? `${folder.emoji} ${folder.label}` : folder.label}
        selectedFolderId={folder.id}
        onOpenPicker={() => setPicker("folder")}
        onSelect={handleFolderSelect}
      />
      {detail.isOwner ? (
        <VisibilityField
          disabled={isSaving || folderIsPublic !== true}
          help={
            folderIsPublic
              ? "전체 공개 링크와 연결된 할 일은 공개 페이지에 표시돼요."
              : "전체 공개 폴더에서만 링크를 공개할 수 있어요."
          }
          isPublic={isPublic}
          onChange={setPrivacy}
        />
      ) : null}
    </View>
  );

  const bottomBar = (
    <LinkFormBottomBar
      afterButtons={
        showFailedProvider ? (
          <LinkAiFailureNotice className={isMobile ? "self-center" : "self-end"}>
            {FAILED_PROVIDER_NOTICE}
          </LinkAiFailureNotice>
        ) : null
      }
      aiDisabled={detail.status === "G"}
      defaultProviderId={defaultProviderId}
      form="edit"
      generateAction={generateAction}
      mode={mode}
      pendingRequest={pendingRequest}
      provider={provider}
      onAiOrganize={() => handleSubmit("ai")}
      onGenerateActionChange={setGenerateAction}
      onOpenProviderStep={() => setPicker("provider")}
      onProviderSelect={handleProviderSelect}
      onSave={handleSave}
    />
  );
  const liveAnnouncement = isWeb ? (
    <Text
      aria-live="polite"
      className="sr-only"
      role="status"
    >
      {providerAnnouncement}
    </Text>
  ) : null;

  return (
    <>
      {isMobile ? (
        <Sheet
          fixedHeader
          fullHeight
          hideCloseButton={picker != null}
          keyboardShouldPersistTaps="handled"
          open
          onCloseRequest={requestClose}
          onOpenChange={handleOpenChange}
        >
          <SheetHeader
            title={
              picker === "folder"
                ? "폴더 선택"
                : picker === "provider"
                  ? "AI 제공자 선택"
                  : EDIT_TITLE
            }
            onBack={picker ? () => setPicker(null) : undefined}
          />
          {picker === "folder" ? (
            <FolderPickerList
              selectedFolderId={folder.id}
              onSelect={handleFolderSelect}
            />
          ) : picker === "provider" ? (
            <AiProviderPickerList
              defaultProviderId={defaultProviderId}
              selectedProviderId={selectedProvider?.providerId ?? null}
              onSelect={handleProviderSelect}
            />
          ) : (
            <>
              {fields}
              <SheetFooter>{bottomBar}</SheetFooter>
            </>
          )}
          {liveAnnouncement}
        </Sheet>
      ) : (
        <Dialog
          open
          onOpenChange={handleOpenChange}
        >
          <DialogContent
            aria-describedby={undefined}
            className="max-h-[80vh] w-[720px] max-w-[90vw] gap-0 overflow-hidden rounded-2xl p-0 shadow-none sm:max-w-[720px]"
            closeDisabled={isSaving}
          >
            <DialogHeader className="border-b border-border px-8 py-6">
              <DialogTitle className="text-xl">{EDIT_TITLE}</DialogTitle>
            </DialogHeader>
            <ScrollView
              className="min-h-0 shrink"
              contentContainerClassName="px-8 pb-6 pt-5"
              contentInsetAdjustmentBehavior="automatic"
              showsVerticalScrollIndicator={false}
            >
              {fields}
            </ScrollView>
            <View className="border-t border-border-soft px-8 pb-5 pt-4">{bottomBar}</View>
            {liveAnnouncement}
          </DialogContent>
        </Dialog>
      )}
      <UnsavedChangesDialog
        open={isCloseConfirmOpen}
        onDiscard={handleClose}
        onOpenChange={setIsCloseConfirmOpen}
        onSave={handleSave}
      />
    </>
  );
}

export { LinkEditForm };
