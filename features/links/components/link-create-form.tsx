import * as React from "react";
import { Pressable, ScrollView, View } from "react-native";

import {
  SheetFooter,
  SheetHeader,
  type SheetScroll,
  useSheetScroll,
} from "@/components/layout/sheet";
import { ActivityIndicator } from "@/components/ui/activity-indicator";
import { type DateValue } from "@/components/ui/date-picker";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { type TimeValue } from "@/components/ui/time-picker";
import { type ActionDraftEditorItem } from "@/features/actions/components/action-draft-list-editor";
import {
  type ActionEditorId,
  type ActionEditorMode,
  type WeekdayValue,
} from "@/features/actions/components/action-editor/action-editor";
import {
  countActionDraftErrors,
  validateActionDrafts,
} from "@/features/actions/lib/action-schedule";
import { actionQueryKeys } from "@/features/actions/queries";
import {
  AiProviderPickerList,
  type AiProviderSelection,
  getProviderSelection,
} from "@/features/ai/components/ai-provider-picker-list";
import { resolveProviderRequest } from "@/features/ai/lib/resolve-provider-request";
import { useRequestAiSummaryMutation } from "@/features/ai/mutations";
import { useAiProviderCatalogQuery, useMyAiProvidersQuery } from "@/features/ai/queries";
import {
  FolderPickerList,
  type FolderPickerSelection,
} from "@/features/folders/components/folder-picker-list";
import { VisibilityField } from "@/features/folders/components/visibility-field";
import { toLinkTitle } from "@/features/imports/lib/build-import-candidates";
import { useClipboardFailureFeedback } from "@/lib/clipboard-feedback";
import { reportError } from "@/lib/error-reporting";
import { cn } from "@/lib/utils";
import { useDisplaySettings } from "@/stores/display-settings";
import { useQrScanStore } from "@/stores/qr-scan";
import { useToastStore } from "@/stores/toast-store";
import { useQueryClient } from "@tanstack/react-query";

import { getLinkDetail } from "../api";
import { buildAiMemoAndActionFields, buildLinkActionRequests } from "../lib/link-create-actions";
import { getLinkPreviewRequestFields } from "../lib/link-preview/link-preview-result";
import { useCreateLinkMutation } from "../mutations";
import { useLinkPreviewQuery } from "../queries";
import type { LinkDetail, LinkPreview } from "../types";
import { LinkCreateBottomBar, type LinkCreateProviderState } from "./link-create-bottom-bar";
import { LinkCreateMemoActions } from "./link-create-memo-actions";
import {
  LinkFolderField,
  LinkFormField,
  LinkTitleInput,
  TITLE_MAX_LENGTH,
  URL_PLACEHOLDER,
  URL_REQUIRED_ERROR,
} from "./link-form-fields";
import { UnsavedChangesDialog } from "./unsaved-changes-dialog";

import { isAxiosError } from "axios";
import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import { type Href, useRouter } from "expo-router";
import { QrCode } from "lucide-react-native/icons";

type LinkCreateFormMode = "wide" | "mobile";
type MobileSheetStep = "form" | "folder-picker" | "ai-model-picker";
// How the URL field got its current value: typed key by key, or filled at once
// (paste, QR, share, clipboard). Typed URLs wait for a pause before the preview.
type UrlFillMode = "typed" | "instant";
type SubmitKind = "save" | "ai";

type FolderDraft = {
  id: string | null;
  label: string;
  isPublic?: boolean;
};

type FieldErrors = { url?: string; title?: string };

type LinkCreateFormHandle = {
  /**
   * Asked before the user closes the form. True when it may close now; false when it
   * holds input and opens the unsaved changes dialog instead.
   */
  requestClose: () => boolean;
};

type LinkCreateFormProps = {
  ref?: React.Ref<LinkCreateFormHandle>;
  mode: LinkCreateFormMode;
  open: boolean;
  initialUrl?: string;
  onCancel: () => void;
  onSaved?: (id: number) => void;
  onMobileSubStepChange?: (isSubStep: boolean) => void;
};

const defaultFolder: FolderDraft = {
  id: null,
  label: "없음",
};

const defaultWeekdays: WeekdayValue[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

const TITLE_REQUIRED_ERROR = "저장하려면 제목이 필요해요";
const TITLE_TOO_LONG_ERROR = `제목은 ${TITLE_MAX_LENGTH}자 이내로 입력해주세요.`;
const URL_HELP = "복사해 둔 링크가 있으면 자동으로 채워요";
const TITLE_LABEL_TAIL = "· AI 정리는 비워도 돼요";
const FOLDER_HELP = "비워 두면 AI 정리가 폴더를 골라요";
const PREVIEW_LOADING_LABEL = "미리보기를 불러오는 중";

function createInitialActions(): ActionDraftEditorItem[] {
  return [];
}

function hasStartedAiSummary({ status, workModel }: LinkDetail) {
  return status === "G" || status === "A" || status === "F" || workModel != null;
}

function getFolderDraft(selection: FolderPickerSelection): FolderDraft {
  if (selection.id == null) {
    return defaultFolder;
  }
  return {
    id: String(selection.id),
    label: selection.emoji ? `${selection.emoji} ${selection.label}` : selection.label,
    isPublic: selection.isPublic,
  };
}

// A change that adds more than one character at once is a paste or an autofill,
// not typing.
function getUrlFillMode(previousUrl: string, nextUrl: string): UrlFillMode {
  return nextUrl.length - previousUrl.length > 1 ? "instant" : "typed";
}

function getFieldErrors(kind: SubmitKind, url: string, title: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!url.trim()) {
    errors.url = URL_REQUIRED_ERROR;
  }
  const trimmedTitle = title.trim();
  if (kind === "save" && !trimmedTitle) {
    errors.title = TITLE_REQUIRED_ERROR;
  } else if (trimmedTitle.length > TITLE_MAX_LENGTH) {
    // A preview title is not cut to the field's limit.
    errors.title = TITLE_TOO_LONG_ERROR;
  }
  return errors;
}

type HostNode = { children?: ArrayLike<HostNode> };

// The action row at `index`: the list wraps the editor list, whose children are the rows.
// Native refs walk the host tree like the DOM does (React Native 0.82+).
function findActionRow(actionList: View, index: number): View | null {
  const list = (actionList as unknown as HostNode).children?.[0];
  return (list?.children?.[index] as View | undefined) ?? null;
}

// Brings the action row at `index` into view once the folded group has opened: the
// dialog scrolls its own body, the sheet scrolls through its handle, and web lets the
// browser bring the row to the middle.
function scrollToActionRow(
  index: number,
  actionList: View | null,
  scrollTarget: { scrollContent: View | null; scrollView: ScrollView | null } | SheetScroll | null,
) {
  if (!actionList) return;
  const row = findActionRow(actionList, index) ?? actionList;
  if (process.env.EXPO_OS === "web") {
    (row as unknown as HTMLElement).scrollIntoView?.({ block: "center" });
    return;
  }
  if (!scrollTarget) return;
  if ("scrollToView" in scrollTarget) {
    scrollTarget.scrollToView(row);
    return;
  }
  const { scrollContent, scrollView } = scrollTarget;
  if (!scrollContent || !scrollView) return;
  row.measureLayout(
    scrollContent,
    (_x, y) => scrollView.scrollTo({ y: Math.max(0, y - 16), animated: true }),
    () => undefined,
  );
}

function LinkCreateForm({
  ref,
  mode,
  open,
  initialUrl,
  onCancel,
  onSaved,
  onMobileSubStepChange,
}: LinkCreateFormProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const pendingQrResult = useQrScanStore((state) => state.pendingResult);
  const clearQrResult = useQrScanStore((state) => state.clear);
  const createLinkMutation = useCreateLinkMutation();
  const resetMutation = createLinkMutation.reset;
  const hasSaveError = Boolean(createLinkMutation.error);
  const invalidateLinkQueries = React.useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["links", "list"] });
    void queryClient.invalidateQueries({ queryKey: ["folders"] });
  }, [queryClient]);
  const clipboardFeedback = useClipboardFailureFeedback();
  const showToast = useToastStore((state) => state.showToast);
  const aiProvidersQuery = useAiProviderCatalogQuery();
  const aiProviders = aiProvidersQuery.data;
  const myProvidersQuery = useMyAiProvidersQuery();
  const myProviders = myProvidersQuery.data;
  const defaultProvider = useDisplaySettings((state) => state.ai.defaultProvider);
  const requestAiSummaryMutation = useRequestAiSummaryMutation();
  // Blocks a second 저장 or AI 정리 press before the pending state re-renders the buttons.
  const isSubmittingRef = React.useRef(false);
  const [url, setUrl] = React.useState("");
  // The URL the form filled in by itself on opening (a shared link or the clipboard). It
  // is not the user's input, so closing with only it asks nothing.
  const [autoFilledUrl, setAutoFilledUrl] = React.useState("");
  const [urlFillMode, setUrlFillMode] = React.useState<UrlFillMode>("instant");
  // Latest URL for async callbacks (the clipboard read) that must not clobber it.
  const urlRef = React.useRef(url);
  React.useEffect(() => {
    urlRef.current = url;
  }, [url]);
  const [title, setTitle] = React.useState("");
  // Set once the user edits the title; a fetched preview never overwrites it.
  const isTitleEditedRef = React.useRef(false);
  const appliedPreviewUrlRef = React.useRef<string | null>(null);
  const [memo, setMemo] = React.useState("");
  const [folder, setFolder] = React.useState<FolderDraft>(defaultFolder);
  const [visibilityDraft, setVisibilityDraft] = React.useState<boolean>();
  const [privateAiLink, setPrivateAiLink] = React.useState<{ id: number; uncertain: boolean }>();
  const [isAiSubmitting, setIsAiSubmitting] = React.useState(false);
  const folderIsPublic = folder.isPublic === true;
  const isPublic = folderIsPublic && (visibilityDraft ?? true);
  const requestVisibility = folderIsPublic ? visibilityDraft : false;
  const [aiProvider, setAiProvider] = React.useState<AiProviderSelection | null>(null);
  const [actions, setActions] = React.useState<ActionDraftEditorItem[]>(createInitialActions);
  const [generateAction, setGenerateAction] = React.useState(false);
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [isMemoActionsOpen, setIsMemoActionsOpen] = React.useState(false);
  // The action row to bring into view after a save stopped on its error.
  const [errorScrollRequest, setErrorScrollRequest] = React.useState<{
    index: number;
  } | null>(null);
  const [mobileSheetStep, setMobileSheetStep] = React.useState<MobileSheetStep>("form");
  const isMobileSubStep = mobileSheetStep !== "form";
  const scrollViewRef = React.useRef<ScrollView>(null);
  const scrollContentRef = React.useRef<View>(null);
  const actionListRef = React.useRef<View>(null);
  const sheetScroll = useSheetScroll();

  // The save failure notice goes away with the next edit.
  const hasSaveErrorRef = React.useRef(hasSaveError);
  React.useLayoutEffect(() => {
    hasSaveErrorRef.current = hasSaveError;
  }, [hasSaveError]);
  const clearSaveError = React.useCallback(() => {
    if (hasSaveErrorRef.current) {
      resetMutation();
    }
  }, [resetMutation]);

  React.useEffect(() => {
    onMobileSubStepChange?.(isMobileSubStep);
  }, [isMobileSubStep, onMobileSubStepChange]);

  React.useEffect(() => {
    return () => onMobileSubStepChange?.(false);
  }, [onMobileSubStepChange]);

  // The provider used when none is picked: the one chosen in settings, else the first.
  const defaultCatalogProvider = React.useMemo(
    () =>
      aiProviders?.find((provider) => provider.providerId === defaultProvider.id) ??
      aiProviders?.[0] ??
      null,
    [aiProviders, defaultProvider.id],
  );
  const defaultProviderId = defaultCatalogProvider?.providerId ?? null;

  React.useEffect(() => {
    if (aiProvider || !defaultCatalogProvider) {
      return;
    }
    setAiProvider(getProviderSelection(defaultCatalogProvider));
  }, [aiProvider, defaultCatalogProvider]);

  const providerState = React.useMemo<LinkCreateProviderState>(() => {
    if (aiProvidersQuery.isLoading) {
      return { status: "loading" };
    }
    const selection =
      aiProvider ?? (defaultCatalogProvider ? getProviderSelection(defaultCatalogProvider) : null);
    if (!selection) {
      return { status: "empty" };
    }
    return {
      status: "ready",
      selection,
      isDefault: selection.providerId === defaultProviderId,
    };
  }, [aiProvider, aiProvidersQuery.isLoading, defaultCatalogProvider, defaultProviderId]);

  const handleClipboardReadFailure = React.useCallback(
    (error: unknown) => {
      reportError(error, {
        area: "link-create-form:clipboard-read",
        extra: {
          mode,
        },
        level: "warning",
      });
      showToast({
        description: clipboardFeedback.description,
        sourceKey: "link-create-clipboard",
        title: clipboardFeedback.title,
        variant: "info",
      });
    },
    [clipboardFeedback.description, clipboardFeedback.title, mode, showToast],
  );

  const linkPreviewQuery = useLinkPreviewQuery(url, { immediate: urlFillMode === "instant" });
  const linkPreview = linkPreviewQuery.preview;
  const isPreviewLoading = linkPreviewQuery.isLoading;

  React.useEffect(() => {
    const previewUrl = linkPreviewQuery.previewUrl;
    if (!linkPreview || !previewUrl || appliedPreviewUrlRef.current === previewUrl) {
      return;
    }
    appliedPreviewUrlRef.current = previewUrl;
    if (!isTitleEditedRef.current) {
      setTitle(linkPreview.title ?? "");
    }
  }, [linkPreview, linkPreviewQuery.previewUrl]);

  const handleUrlChange = React.useCallback(
    (nextUrl: string) => {
      setUrlFillMode(getUrlFillMode(url, nextUrl));
      setUrl(nextUrl);
      setErrors((current) => (current.url ? { ...current, url: undefined } : current));
      clearSaveError();
    },
    [clearSaveError, url],
  );

  const fillUrlInstantly = React.useCallback((nextUrl: string) => {
    setUrlFillMode("instant");
    setUrl(nextUrl);
  }, []);

  const handleTitleChange = React.useCallback(
    (nextTitle: string) => {
      // Clearing the title hands it back to the preview.
      isTitleEditedRef.current = nextTitle.trim().length > 0;
      setTitle(nextTitle);
      setErrors((current) => (current.title ? { ...current, title: undefined } : current));
      clearSaveError();
    },
    [clearSaveError],
  );

  // A title cleared while the preview is in takes the preview's title back once the
  // field is left; a later preview fills an empty field by itself.
  const handleTitleBlur = React.useCallback(() => {
    const previewTitle = linkPreview?.title?.trim();
    if (title.trim() || !previewTitle) {
      return;
    }
    isTitleEditedRef.current = false;
    setTitle(previewTitle);
    setErrors((current) => (current.title ? { ...current, title: undefined } : current));
  }, [linkPreview?.title, title]);

  const handleMemoChange = React.useCallback(
    (nextMemo: string) => {
      setMemo(nextMemo);
      clearSaveError();
    },
    [clearSaveError],
  );

  const handleFolderSelect = React.useCallback(
    (selection: FolderPickerSelection) => {
      setFolder(getFolderDraft(selection));
      clearSaveError();
    },
    [clearSaveError],
  );

  const handleProviderSelect = React.useCallback(
    (selection: AiProviderSelection) => {
      setAiProvider(selection);
      clearSaveError();
    },
    [clearSaveError],
  );

  const handleGenerateActionChange = React.useCallback(
    (next: boolean) => {
      setGenerateAction(next);
      clearSaveError();
    },
    [clearSaveError],
  );

  const resetForm = React.useCallback(() => {
    setUrl("");
    setAutoFilledUrl("");
    setUrlFillMode("instant");
    setTitle("");
    isTitleEditedRef.current = false;
    appliedPreviewUrlRef.current = null;
    setMemo("");
    setFolder(defaultFolder);
    setVisibilityDraft(undefined);
    setPrivateAiLink(undefined);
    setAiProvider(null);
    setActions(createInitialActions());
    setGenerateAction(false);
    setErrors({});
    setIsMemoActionsOpen(false);
    setErrorScrollRequest(null);
    setMobileSheetStep("form");
    resetMutation();
  }, [resetMutation]);

  React.useEffect(() => {
    if (!open) {
      resetForm();
      return;
    }

    const sharedUrl = initialUrl?.trim();
    if (sharedUrl) {
      fillUrlInstantly(sharedUrl);
      setAutoFilledUrl(sharedUrl);
      return;
    }

    Clipboard.getStringAsync()
      .then((clipboardText) => {
        const nextUrl = clipboardText.trim();
        if (nextUrl) {
          // Don't clobber a URL that arrived (e.g. a shared link) while this async
          // clipboard read was in flight behind the iOS paste-permission prompt.
          if (!urlRef.current) {
            fillUrlInstantly(nextUrl);
            setAutoFilledUrl(nextUrl);
          }
        }
      })
      .catch((error: unknown) => {
        handleClipboardReadFailure(error);
      });
  }, [fillUrlInstantly, handleClipboardReadFailure, initialUrl, open, resetForm]);

  const updateAction = React.useCallback(
    (actionId: ActionEditorId, patch: Partial<ActionDraftEditorItem>) => {
      setActions((currentActions) =>
        currentActions.map((action) => (action.id === actionId ? { ...action, ...patch } : action)),
      );
      clearSaveError();
    },
    [clearSaveError],
  );

  const handleAddAction = React.useCallback(() => {
    setActions((currentActions) => [
      ...currentActions,
      {
        id: `${Date.now()}-${currentActions.length}`,
        title: "",
        mode: "none",
        selectedWeekdays: defaultWeekdays,
        date: null,
        time: null,
      },
    ]);
    clearSaveError();
  }, [clearSaveError]);

  const handleActionTitleChange = React.useCallback(
    (actionId: ActionEditorId, nextTitle: string) =>
      updateAction(actionId, { title: nextTitle, titleError: null }),
    [updateAction],
  );

  const handleActionModeChange = React.useCallback(
    (actionId: ActionEditorId, nextMode: ActionEditorMode) =>
      updateAction(actionId, { mode: nextMode, validationError: null, titleError: null }),
    [updateAction],
  );

  const handleActionWeekdaysChange = React.useCallback(
    (actionId: ActionEditorId, nextWeekdays: WeekdayValue[]) =>
      updateAction(actionId, { selectedWeekdays: nextWeekdays, validationError: null }),
    [updateAction],
  );

  const handleActionDateChange = React.useCallback(
    (actionId: ActionEditorId, nextDate: DateValue) =>
      updateAction(actionId, { date: nextDate, validationError: null }),
    [updateAction],
  );

  const handleActionTimeChange = React.useCallback(
    (actionId: ActionEditorId, nextTime: TimeValue) =>
      updateAction(actionId, { time: nextTime, validationError: null }),
    [updateAction],
  );

  const handleRemoveAction = React.useCallback(
    (actionId: ActionEditorId) => {
      setActions((currentActions) => currentActions.filter((action) => action.id !== actionId));
      clearSaveError();
    },
    [clearSaveError],
  );

  React.useEffect(() => {
    if (!errorScrollRequest) {
      return;
    }
    const frame = requestAnimationFrame(() => {
      scrollToActionRow(
        errorScrollRequest.index,
        actionListRef.current,
        sheetScroll ?? {
          scrollContent: scrollContentRef.current,
          scrollView: scrollViewRef.current,
        },
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [errorScrollRequest, sheetScroll]);

  const handleScanQr = React.useCallback(() => {
    router.push("/qr-scan" as Href);
  }, [router]);

  React.useEffect(() => {
    if (!open || pendingQrResult == null) {
      return;
    }
    fillUrlInstantly(pendingQrResult);
    clearQrResult();
  }, [clearQrResult, fillUrlInstantly, open, pendingQrResult]);

  // Checks the URL, the title and the actions before any request (N1). A stop shows
  // only the field errors and the action errors; an action error inside the folded
  // group opens it and brings the first one into view.
  const checkBeforeSubmit = React.useCallback(
    (kind: SubmitKind): boolean => {
      resetMutation();
      const fieldErrors = getFieldErrors(kind, url, title);
      const checkedActions = validateActionDrafts(actions);
      setErrors(fieldErrors);
      setActions(checkedActions.actions);
      if (checkedActions.firstErrorId != null) {
        const index = checkedActions.actions.findIndex(
          (action) => action.id === checkedActions.firstErrorId,
        );
        setIsMemoActionsOpen(true);
        setErrorScrollRequest({ index });
      }
      return Object.keys(fieldErrors).length === 0 && !checkedActions.hasError;
    },
    [resetMutation, title, actions, url],
  );

  const handleAiOrganize = React.useCallback(async () => {
    if (isSubmittingRef.current || (!privateAiLink && !checkBeforeSubmit("ai"))) {
      return;
    }
    const trimmedUrl = url.trim();
    const trimmedTitle = title.trim();

    // userProviderId only exists on the caller's own providers, so the request is
    // built from myProviders — the catalog the picker shows cannot supply it.
    const target = resolveProviderRequest(myProviders, aiProvider?.providerId ?? null);
    if (!target) {
      showToast({
        description: "사용할 AI 제공자를 먼저 선택해주세요.",
        sourceKey: "link-create-ai-model",
        title: "AI 제공자가 필요해요",
        variant: "info",
      });
      return;
    }

    isSubmittingRef.current = true;
    setIsAiSubmitting(true);
    let savedLink = privateAiLink;
    const folderId = folder.id ? Number(folder.id) : null;
    const aiMemoAndActionFields = buildAiMemoAndActionFields(memo, actions);
    const previewFields = getLinkPreviewRequestFields(linkPreview);

    try {
      if (!savedLink && visibilityDraft === false) {
        const { data } = await createLinkMutation.mutateAsync({
          folderId,
          isPublic: false,
          memo: aiMemoAndActionFields.memo,
          sourceType: "INPUT",
          tags: [],
          title: toLinkTitle(trimmedTitle, trimmedUrl),
          actions: aiMemoAndActionFields.actions ?? [],
          url: trimmedUrl,
          ...previewFields,
        });
        savedLink = { id: data.id, uncertain: false };
        setPrivateAiLink(savedLink);
        if (aiMemoAndActionFields.actions) {
          void queryClient.invalidateQueries({ queryKey: actionQueryKeys.lists() });
        }
      }

      let newLinkId = savedLink?.id;
      let shouldRequestAi = true;
      if (savedLink?.uncertain) {
        const { data } = await getLinkDetail(savedLink.id);
        shouldRequestAi = !hasStartedAiSummary(data);
        if (shouldRequestAi && data.status !== "C") {
          throw new Error("The server did not report the saved link's AI status");
        }
      }
      if (shouldRequestAi) {
        try {
          const { data } = await requestAiSummaryMutation.mutateAsync({
            id: savedLink?.id,
            folderId,
            generateAction,
            modelId: target.modelId,
            title: trimmedTitle || null,
            url: trimmedUrl,
            userProviderId: target.userProviderId,
            ...previewFields,
            ...(!savedLink ? aiMemoAndActionFields : {}),
          });
          newLinkId = data?.id ?? newLinkId;
        } catch (error) {
          if (!savedLink) throw error;
          const status = isAxiosError(error) ? error.response?.status : undefined;
          if (status != null && status >= 400 && status < 500 && status !== 408) {
            savedLink = { ...savedLink, uncertain: false };
            setPrivateAiLink(savedLink);
            throw error;
          }
          savedLink = { ...savedLink, uncertain: true };
          setPrivateAiLink(savedLink);
          const detail = await getLinkDetail(savedLink.id).catch(() => undefined);
          if (!detail || !hasStartedAiSummary(detail.data)) throw error;
        }
      }

      showToast({
        description: "AI 정리 요청이 접수되었어요.",
        sourceKey: "link-create-ai-organize",
        title: "AI 정리 시작",
        variant: "success",
      });

      invalidateLinkQueries();
      // The actions sent with the request now exist, so the 액션 lists are stale.
      if (!savedLink && aiMemoAndActionFields.actions) {
        void queryClient.invalidateQueries({ queryKey: actionQueryKeys.lists() });
      }
      resetForm();
      onCancel();
      // Surface the newly-queued link so the user can watch it move through G → A.
      if (newLinkId != null) {
        if (onSaved) {
          onSaved(newLinkId);
        } else if (mode === "wide") {
          router.replace(`/links?linkId=${newLinkId}` as Href);
        } else {
          router.push(`/links/${newLinkId}` as Href);
        }
      }
    } catch (error: unknown) {
      reportError(error, {
        area: "link-create-form:ai-organize",
        extra: { mode },
      });
      showToast({
        description: savedLink
          ? savedLink.uncertain
            ? "링크는 나만 보기로 저장됐어요. 다음 시도에서 접수 여부를 확인해요."
            : "링크는 나만 보기로 저장됐어요. AI 정리만 다시 시도할 수 있어요."
          : "AI 정리 요청에 실패했어요. 잠시 후 다시 시도해주세요.",
        sourceKey: "link-create-ai-organize",
        title: "AI 정리 실패",
        variant: "error",
      });
    } finally {
      setIsAiSubmitting(false);
      isSubmittingRef.current = false;
    }
  }, [
    aiProvider?.providerId,
    checkBeforeSubmit,
    createLinkMutation,
    folder.id,
    myProviders,
    generateAction,
    invalidateLinkQueries,
    linkPreview,
    memo,
    mode,
    onCancel,
    onSaved,
    privateAiLink,
    queryClient,
    requestAiSummaryMutation,
    resetForm,
    router,
    showToast,
    title,
    actions,
    url,
    visibilityDraft,
  ]);

  // Saves even while the preview is still loading: the link then goes without its
  // images, and the server fills the thumbnail in later (alink-backend#195).
  const handleSave = React.useCallback(async () => {
    if (isSubmittingRef.current) return;
    if (privateAiLink) {
      resetForm();
      onCancel();
      onSaved?.(privateAiLink.id);
      return;
    }
    if (!checkBeforeSubmit("save")) {
      return;
    }

    isSubmittingRef.current = true;
    try {
      const actionPayload = buildLinkActionRequests(actions);

      const response = await createLinkMutation.mutateAsync({
        url: url.trim(),
        title: title.trim(),
        memo: memo.trim() || undefined,
        tags: [],
        sourceType: "INPUT",
        folderId: folder.id ? Number(folder.id) : null,
        isPublic: requestVisibility,
        actions: actionPayload,
        ...getLinkPreviewRequestFields(linkPreview),
      });

      invalidateLinkQueries();
      if (actionPayload.length > 0) {
        void queryClient.invalidateQueries({ queryKey: actionQueryKeys.lists() });
      }
      resetForm();
      onSaved?.(response.data.id);
    } catch (error: unknown) {
      reportError(error, {
        area: "link-create-form:save",
        extra: { mode },
      });
    } finally {
      isSubmittingRef.current = false;
    }
  }, [
    checkBeforeSubmit,
    createLinkMutation,
    folder.id,
    requestVisibility,
    invalidateLinkQueries,
    linkPreview,
    memo,
    mode,
    onCancel,
    onSaved,
    privateAiLink,
    queryClient,
    resetForm,
    title,
    actions,
    url,
  ]);

  const pendingRequest = isAiSubmitting ? "ai" : createLinkMutation.isPending ? "save" : null;
  const isBusy = pendingRequest != null;
  const fieldsDisabled = isBusy || privateAiLink != null;

  // Anything the user put in that closing would throw away. A title that is only the
  // preview's, a blank action row and the default provider do not count.
  const trimmedTitle = title.trim();
  const hasInput =
    (url.trim() !== "" && url.trim() !== autoFilledUrl.trim()) ||
    (trimmedTitle !== "" && trimmedTitle !== (linkPreview?.title ?? "").trim()) ||
    memo.trim() !== "" ||
    actions.some((action) => action.title.trim() !== "" || action.mode !== "none") ||
    folder.id != null ||
    (aiProvider != null && aiProvider.providerId !== defaultProviderId) ||
    generateAction;
  const [isCloseConfirmOpen, setIsCloseConfirmOpen] = React.useState(false);
  const requestClose = React.useCallback(() => {
    if (isAiSubmitting && visibilityDraft === false) return false;
    if (!hasInput || isBusy || privateAiLink) {
      return true;
    }
    setIsCloseConfirmOpen(true);
    return false;
  }, [hasInput, isAiSubmitting, isBusy, privateAiLink, visibilityDraft]);
  React.useImperativeHandle(ref, () => ({ requestClose }), [requestClose]);

  const handleDiscardAndClose = React.useCallback(() => {
    setIsCloseConfirmOpen(false);
    onCancel();
  }, [onCancel]);
  const handleSaveFromConfirm = React.useCallback(() => {
    setIsCloseConfirmOpen(false);
    void handleSave();
  }, [handleSave]);
  const closeConfirm = (
    <UnsavedChangesDialog
      open={isCloseConfirmOpen}
      onDiscard={handleDiscardAndClose}
      onOpenChange={setIsCloseConfirmOpen}
      onSave={handleSaveFromConfirm}
    />
  );

  const bottomBar = (
    <LinkCreateBottomBar
      defaultProviderId={defaultProviderId}
      generateAction={generateAction}
      hasSaveError={hasSaveError}
      mode={mode}
      pendingRequest={pendingRequest}
      provider={providerState}
      actionErrorCount={countActionDraftErrors(actions)}
      onAiOrganize={handleAiOrganize}
      onGenerateActionChange={handleGenerateActionChange}
      onOpenProviderStep={() => setMobileSheetStep("ai-model-picker")}
      onProviderSelect={handleProviderSelect}
      onSave={handleSave}
    />
  );

  const memoActions = (
    <View className="border-t border-border-soft pt-5">
      <LinkCreateMemoActions
        actionListRef={actionListRef}
        disabled={fieldsDisabled}
        memo={memo}
        mode={mode}
        open={isMemoActionsOpen}
        actions={actions}
        onAddAction={handleAddAction}
        onChangeActionDate={handleActionDateChange}
        onChangeActionMode={handleActionModeChange}
        onChangeActionTime={handleActionTimeChange}
        onChangeActionTitle={handleActionTitleChange}
        onChangeActionWeekdays={handleActionWeekdaysChange}
        onMemoChange={handleMemoChange}
        onOpenChange={setIsMemoActionsOpen}
        onRemoveAction={handleRemoveAction}
      />
    </View>
  );

  const isMobile = mode === "mobile";
  const urlInput = (
    <Input
      accessibilityLabel="URL"
      aria-invalid={Boolean(errors.url)}
      className={cn(
        "min-w-0 rounded-xl px-3.5",
        isMobile ? "h-11 text-base" : "h-10 text-sm",
        errors.url && "border-destructive/70",
      )}
      value={url}
      editable={!fieldsDisabled}
      autoCapitalize="none"
      keyboardType="url"
      placeholder={URL_PLACEHOLDER}
      onChangeText={handleUrlChange}
    />
  );
  const urlField = (
    <LinkFormField
      error={errors.url}
      help={url.trim() ? null : URL_HELP}
      label="URL"
    >
      {isMobile ? (
        <View className="flex-row gap-2">
          <View className="min-w-0 flex-1">{urlInput}</View>
          <Pressable
            accessibilityLabel="QR 스캔"
            accessibilityRole="button"
            className="size-11 shrink-0 items-center justify-center rounded-xl border border-input bg-card active:bg-accent"
            disabled={fieldsDisabled}
            onPress={handleScanQr}
          >
            <Icon
              as={QrCode}
              size={18}
              className="text-foreground"
            />
          </Pressable>
        </View>
      ) : (
        urlInput
      )}
    </LinkFormField>
  );
  const titleField = (
    <LinkFormField
      error={errors.title}
      label="제목"
      labelTail={TITLE_LABEL_TAIL}
    >
      <TitleField isLoading={isPreviewLoading}>
        <LinkTitleInput
          error={errors.title}
          isMobile={isMobile}
          className={isPreviewLoading ? "pr-10" : undefined}
          value={title}
          editable={!fieldsDisabled}
          onBlur={handleTitleBlur}
          onChangeText={handleTitleChange}
        />
      </TitleField>
    </LinkFormField>
  );
  const folderField = (
    <LinkFolderField
      disabled={fieldsDisabled}
      help={folder.id == null ? FOLDER_HELP : null}
      isMobile={isMobile}
      label={folder.label}
      selectedFolderId={folder.id ? Number(folder.id) : null}
      onOpenPicker={() => setMobileSheetStep("folder-picker")}
      onSelect={handleFolderSelect}
    />
  );
  const visibilityField = (
    <VisibilityField
      disabled={fieldsDisabled || !folderIsPublic}
      help={
        folderIsPublic
          ? "전체 공개 링크와 연결된 할 일은 공개 페이지에 표시돼요."
          : "전체 공개 폴더에서만 링크를 공개할 수 있어요."
      }
      isPublic={isPublic}
      onChange={(next) => {
        setVisibilityDraft(next);
        clearSaveError();
      }}
    />
  );

  if (isMobile) {
    const stepTitle =
      mobileSheetStep === "folder-picker"
        ? "폴더 선택"
        : mobileSheetStep === "ai-model-picker"
          ? "AI 제공자 선택"
          : "새 링크 추가";

    return (
      <View className="w-full">
        <View className="gap-5">
          <SheetHeader
            title={stepTitle}
            onBack={isMobileSubStep ? () => setMobileSheetStep("form") : undefined}
          />

          {mobileSheetStep === "form" ? (
            <>
              <View className="gap-3.5">
                <GroupTitle>링크</GroupTitle>
                <LinkPreviewImage
                  isLoading={isPreviewLoading}
                  mode={mode}
                  preview={linkPreview}
                />
                {urlField}
                {titleField}
                {folderField}
                {visibilityField}
              </View>
              {memoActions}

              <SheetFooter>{bottomBar}</SheetFooter>
            </>
          ) : mobileSheetStep === "folder-picker" ? (
            <FolderPickerList
              selectedFolderId={folder.id ? Number(folder.id) : null}
              onSelect={(selection) => {
                handleFolderSelect(selection);
                setMobileSheetStep("form");
              }}
            />
          ) : (
            <AiProviderPickerList
              defaultProviderId={defaultProviderId}
              selectedProviderId={
                providerState.status === "ready" ? providerState.selection.providerId : null
              }
              onSelect={(selection) => {
                handleProviderSelect(selection);
                setMobileSheetStep("form");
              }}
            />
          )}
        </View>
        {closeConfirm}
      </View>
    );
  }

  return (
    <View className="min-h-0 shrink">
      <ScrollView
        ref={scrollViewRef}
        className="min-h-0 shrink"
        contentContainerClassName="px-8 pb-6 pt-5"
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
      >
        <View
          ref={scrollContentRef}
          className="gap-6"
        >
          <View className="gap-3.5">
            <GroupTitle>링크</GroupTitle>
            <View className="flex-row items-start gap-4">
              <LinkPreviewImage
                isLoading={isPreviewLoading}
                mode={mode}
                preview={linkPreview}
              />
              <View className="min-w-0 flex-1 gap-3.5">
                {urlField}
                {titleField}
                {folderField}
                {visibilityField}
              </View>
            </View>
          </View>
          {memoActions}
        </View>
      </ScrollView>

      <View className="border-t border-border-soft pb-5 pl-8 pr-6 pt-4">{bottomBar}</View>
      {closeConfirm}
    </View>
  );
}

function GroupTitle({ children }: { children: React.ReactNode }) {
  return (
    <Text
      accessibilityRole="header"
      className="text-sm font-bold text-foreground"
    >
      {children}
    </Text>
  );
}

// Main image of the fetched preview, beside the fields (wide) or above them (mobile),
// only when the page has one. While the preview loads, the slot shows a spinner.
function LinkPreviewImage({
  isLoading,
  mode,
  preview,
}: {
  isLoading: boolean;
  mode: LinkCreateFormMode;
  preview: LinkPreview | null;
}) {
  const thumbnailUrl = preview?.thumbnailUrl ?? null;
  const [failedUrl, setFailedUrl] = React.useState<string | null>(null);
  const frameClassName = cn(
    "shrink-0 overflow-hidden border border-border bg-muted",
    mode === "wide"
      ? "h-[110px] w-[176px] rounded-xl"
      : "aspect-video max-h-[240px] w-full rounded-[14px]",
  );

  if (isLoading) {
    return (
      <View
        accessibilityLabel="대표 이미지를 불러오는 중"
        className={cn(frameClassName, "items-center justify-center")}
        testID="link-create-preview-image-loading"
      >
        <ActivityIndicator />
      </View>
    );
  }

  if (!thumbnailUrl || failedUrl === thumbnailUrl) {
    return null;
  }

  return (
    <View
      className={frameClassName}
      testID="link-create-preview-image"
    >
      <Image
        accessibilityLabel="대표 이미지"
        contentFit="cover"
        source={{ uri: thumbnailUrl }}
        style={{ height: "100%", width: "100%" }}
        onError={() => setFailedUrl(thumbnailUrl)}
      />
    </View>
  );
}

// The title stays typeable while the preview loads; the spinner only says that a
// title may still arrive.
function TitleField({ children, isLoading }: { children: React.ReactNode; isLoading: boolean }) {
  return (
    <View className="relative justify-center">
      {children}
      {isLoading ? (
        <View
          accessibilityLabel={PREVIEW_LOADING_LABEL}
          className="absolute right-3"
          pointerEvents="none"
          testID="link-create-title-loading"
        >
          <ActivityIndicator />
        </View>
      ) : null}
    </View>
  );
}

export { LinkCreateForm };
export type { LinkCreateFormHandle, LinkCreateFormMode };
