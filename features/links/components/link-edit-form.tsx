import * as React from "react";
import { AccessibilityInfo, ScrollView, View } from "react-native";

import { Sheet, SheetFooter, SheetHeader } from "@/components/layout/sheet";
import { ActivityIndicator } from "@/components/ui/activity-indicator";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { Textarea } from "@/components/ui/textarea";
import {
  FolderPickerList,
  type FolderPickerSelection,
} from "@/features/folders/components/folder-picker-list";
import { VisibilityField } from "@/features/folders/components/visibility-field";
import { useFoldersQuery } from "@/features/folders/queries";
import { cn } from "@/lib/utils";
import { useDisplaySettings } from "@/stores/display-settings";
import { useToastStore } from "@/stores/toast-store";

import { useLinkEdit } from "../hooks/use-link-edit";
import { getSaveLabelClassName } from "../lib/save-label-class-name";
import type { LinkDetail } from "../types";
import {
  LinkFolderField,
  LinkFormField,
  LinkTitleInput,
  TITLE_MAX_LENGTH,
  URL_PLACEHOLDER,
  URL_REQUIRED_ERROR,
} from "./link-form-fields";
import { UnsavedChangesDialog } from "./unsaved-changes-dialog";

import { Save } from "lucide-react-native/icons";

const EDIT_TITLE = "링크 수정";
const SUMMARY_PLACEHOLDER = "AI 정리하면 AI가 정리해준 요약이 들어가요";
const isWeb = process.env.EXPO_OS === "web";

type LinkEditFormProps = {
  detail: LinkDetail;
  mode: "wide" | "mobile";
  triggerRef: React.RefObject<View | null>;
  onClose: () => void;
};

function LinkEditTextarea({
  isMobile,
  value,
  placeholder,
  ...props
}: React.ComponentProps<typeof Textarea> & { isMobile: boolean }) {
  const [nativeHeight, setNativeHeight] = React.useState<number>();
  const fontClassName = isMobile ? "text-base" : "text-sm";
  const input = (
    <Textarea
      className={cn(
        "rounded-xl px-3.5 shadow-none web:resize-none web:[field-sizing:content] web:[overflow-wrap:anywhere]",
        fontClassName,
      )}
      numberOfLines={isWeb ? 2 : 0}
      placeholder={placeholder}
      scrollEnabled={false}
      style={nativeHeight === undefined ? undefined : { height: nativeHeight }}
      value={value}
      {...props}
    />
  );

  if (isWeb) return input;

  return (
    <View className="relative">
      <View
        accessibilityElementsHidden
        className="absolute inset-x-0 top-0 opacity-0"
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
      >
        <Text
          className={cn("px-4 py-2", fontClassName)}
          onLayout={({ nativeEvent }) => setNativeHeight(Math.ceil(nativeEvent.layout.height) + 2)}
        >
          {`${value || placeholder || ""}\u200b`}
        </Text>
      </View>
      {input}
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
  const [isFolderPickerOpen, setIsFolderPickerOpen] = React.useState(false);
  const [isCloseConfirmOpen, setIsCloseConfirmOpen] = React.useState(false);
  const [urlError, setUrlError] = React.useState<string>();
  const foldersQuery = useFoldersQuery({ size: 15 });
  const showToast = useToastStore((state) => state.showToast);
  const accent = useDisplaySettings((state) => state.display.accent);
  const theme = useDisplaySettings((state) => state.display.theme);
  const { isSaving, savedFields, save } = useLinkEdit(detail);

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
    setIsFolderPickerOpen(false);
  };

  const handleSave = async () => {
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

    const saved = await save(
      {
        url: url.trim(),
        title: trimmedTitle,
        summary: summary.trim() || null,
        folderId: folder.id,
      },
      folder,
      folderIsPublic ? privacy : undefined,
    );
    if (saved) {
      handleClose();
      showToast({ title: "수정했어요.", variant: "success", sourceKey: "link-detail-edit" });
    }
  };

  const fields = (
    <View
      className="gap-3.5"
      testID="link-edit-fields"
    >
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
        onOpenPicker={() => setIsFolderPickerOpen(true)}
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

  const saveLabelClassName = getSaveLabelClassName(accent, theme);
  const saveButton = (
    <Button
      className={cn(
        "flex-row gap-2 rounded-xl bg-primary/15 shadow-none active:bg-primary/20 web:hover:bg-primary/20",
        isMobile ? "h-12 sm:h-12" : "h-10 min-w-[104px] self-end px-[18px] sm:h-10",
      )}
      disabled={isSaving}
      variant="secondary"
      onPress={handleSave}
    >
      {isSaving ? (
        <ActivityIndicator accessibilityLabel="저장 중" />
      ) : (
        <Icon
          as={Save}
          className={saveLabelClassName}
          size={isMobile ? 18 : 16}
        />
      )}
      <Text className={cn("font-semibold", isMobile ? "text-base" : "text-sm", saveLabelClassName)}>
        저장
      </Text>
    </Button>
  );

  return (
    <>
      {isMobile ? (
        <Sheet
          fixedHeader
          fullHeight
          hideCloseButton={isFolderPickerOpen}
          keyboardShouldPersistTaps="handled"
          open
          onCloseRequest={requestClose}
          onOpenChange={handleOpenChange}
        >
          <SheetHeader
            title={isFolderPickerOpen ? "폴더 선택" : EDIT_TITLE}
            onBack={isFolderPickerOpen ? () => setIsFolderPickerOpen(false) : undefined}
          />
          {isFolderPickerOpen ? (
            <FolderPickerList
              selectedFolderId={folder.id}
              onSelect={handleFolderSelect}
            />
          ) : (
            <>
              {fields}
              <SheetFooter>{saveButton}</SheetFooter>
            </>
          )}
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
            <View className="border-t border-border-soft px-8 pb-5 pt-4">{saveButton}</View>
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
