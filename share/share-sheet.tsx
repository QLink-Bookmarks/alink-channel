import * as React from "react";
import { View } from "react-native";
import type { GestureType } from "react-native-gesture-handler";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { AiProviderWithModels } from "@/features/ai/types";
import type { Folder } from "@/features/folders/types";
import { getThumbnailCandidatesFromMeta } from "@/features/links/lib/link-preview/parse-link-preview-html";

import { ArchivedSuccess } from "./archived-success";
import {
  createSharedFolder,
  createSharedLink,
  fetchFolders,
  fetchProviderModels,
  hasAuth,
  requestSharedAiSummary,
} from "./share-api";
import { ShareFailureToast } from "./share-failure-toast";
import { ShareFolderStep } from "./share-folder-step";
import { ShareLinkHeader } from "./share-link-header";
import {
  type FetchedPage,
  fetchPage,
  getPreprocessedMeta,
  getSharedDomain,
  getSharedTitle,
  getSharedUrl,
  isHttpUrl,
  isUrlLikeTitle,
  storeSharedThumbnail,
} from "./share-link-info";
import { ShareMainStep } from "./share-main-step";
import { ShareNotice } from "./share-notice";
import {
  SAVE_FAILURE_MESSAGE,
  type ShareFolderChoice,
  type ShareModelOption,
  type ShareStep,
  type ShareSubmitKind,
  UNCATEGORIZED_CHOICE,
  toFolderChoice,
  toModelOptions,
} from "./share-options";
import { ShareProviderPopover } from "./share-provider-popover";
import { ShareSheetFrame } from "./share-sheet-frame";
import { DEFAULT_SHEET_HEIGHT, getFolderStepHeight } from "./share-sheet-height";
import { ShareStepLayer, type ShareStepPosition } from "./share-step-layer";
import { useShareKeyboard } from "./use-share-keyboard";

import { close, openHostApp } from "expo-share-extension";
import { Link2Off, LogIn } from "lucide-react-native/icons";

type ShareSheetProps = {
  url?: string;
  text?: string;
  preprocessingResults?: unknown;
};

type Phase = "loading" | "unauthenticated" | "invalid" | "ready";

type MeasuredStep = "main" | "notice";

type MeasuredHeights = Partial<Record<MeasuredStep, number>>;

function getStepPosition(step: ShareStep, current: ShareStep): ShareStepPosition {
  if (step === current) return 0;
  return step === "main" ? -1 : 1;
}

function ShareSheet({ url, text, preprocessingResults }: ShareSheetProps) {
  const sharedUrl = getSharedUrl(url, text, preprocessingResults);
  // Title from the in-page preprocessing if present; otherwise fetch the page
  // <title>. URL is only the last-resort fallback.
  const preprocessedTitle = getSharedTitle(preprocessingResults, "");
  // Main image candidates come from the preprocessing meta tags when there are
  // any; otherwise from the page HTML fetched below.
  const preprocessedMeta = getPreprocessedMeta(preprocessingResults);
  const hasPreprocessedMeta = preprocessedMeta !== null;
  const metaThumbnailCandidates = React.useMemo(
    () => getThumbnailCandidatesFromMeta(preprocessedMeta, sharedUrl),
    [preprocessedMeta, sharedUrl],
  );
  const [fetchedPage, setFetchedPage] = React.useState<FetchedPage | null>(null);
  const [isPageFetching, setIsPageFetching] = React.useState(false);
  const fetchedPageRef = React.useRef<Promise<FetchedPage | null> | null>(null);
  const title = preprocessedTitle || fetchedPage?.title || sharedUrl;
  const thumbnailUri = hasPreprocessedMeta
    ? (metaThumbnailCandidates[0] ?? null)
    : (fetchedPage?.thumbnailCandidates[0] ?? null);

  React.useEffect(() => {
    fetchedPageRef.current = null;
    if ((preprocessedTitle && hasPreprocessedMeta) || !isHttpUrl(sharedUrl)) {
      return;
    }
    let active = true;
    const pagePromise = fetchPage(sharedUrl);
    fetchedPageRef.current = pagePromise;
    setIsPageFetching(true);
    void pagePromise.then((page) => {
      if (!active) return;
      setFetchedPage(page);
      setIsPageFetching(false);
    });
    return () => {
      active = false;
    };
  }, [hasPreprocessedMeta, preprocessedTitle, sharedUrl]);

  const getThumbnailCandidates = React.useCallback(async () => {
    if (hasPreprocessedMeta) return metaThumbnailCandidates;
    const page = await fetchedPageRef.current;
    return page?.thumbnailCandidates ?? [];
  }, [hasPreprocessedMeta, metaThumbnailCandidates]);

  const [phase, setPhase] = React.useState<Phase>(() =>
    isHttpUrl(sharedUrl) ? "loading" : "invalid",
  );
  const [folders, setFolders] = React.useState<Folder[]>([]);
  const [models, setModels] = React.useState<ShareModelOption[]>([]);
  const [folder, setFolder] = React.useState<ShareFolderChoice>(UNCATEGORIZED_CHOICE);
  const [model, setModel] = React.useState<ShareModelOption | null>(null);
  const [generateAction, setGenerateAction] = React.useState(false);
  const [step, setStep] = React.useState<ShareStep>("main");
  const [isProviderOpen, setIsProviderOpen] = React.useState(false);
  const providerTriggerRef = React.useRef<View>(null);
  const [submitting, setSubmitting] = React.useState<ShareSubmitKind | null>(null);
  const [hasSucceeded, setHasSucceeded] = React.useState(false);
  const [toastKey, setToastKey] = React.useState<number | null>(null);
  const nextToastKeyRef = React.useRef(0);
  const sheetPanRef = React.useRef<GestureType>(undefined);
  const submitLockRef = React.useRef(false);
  const [availableHeight, setAvailableHeight] = React.useState(DEFAULT_SHEET_HEIGHT);
  const [folderInputHeight, setFolderInputHeight] = React.useState(0);
  const [measuredHeights, setMeasuredHeights] = React.useState<MeasuredHeights>({});
  const isReducedMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { rootRef, handleRootLayout, overlap } = useShareKeyboard();

  React.useEffect(() => {
    let active = true;
    (async () => {
      if (!isHttpUrl(sharedUrl)) {
        if (active) setPhase("invalid");
        return;
      }
      if (!(await hasAuth())) {
        if (active) setPhase("unauthenticated");
        return;
      }
      const [folderList, providerModels] = await Promise.all([
        fetchFolders().catch(() => [] as Folder[]),
        fetchProviderModels().catch(() => [] as AiProviderWithModels[]),
      ]);
      if (!active) return;
      const modelOptions = toModelOptions(providerModels);
      setFolders(folderList);
      setModels(modelOptions);
      setModel(modelOptions[0] ?? null);
      setPhase("ready");
    })();
    return () => {
      active = false;
    };
  }, [sharedUrl]);

  const submit = React.useCallback(
    async (kind: ShareSubmitKind) => {
      if (submitLockRef.current || phase !== "ready") return;
      if (isProviderOpen) {
        setIsProviderOpen(false);
        return;
      }
      if (kind === "ai" && !model) return;
      submitLockRef.current = true;
      setSubmitting(kind);
      try {
        const thumbnailUrl = await storeSharedThumbnail(sharedUrl, await getThumbnailCandidates());
        if (kind === "save") {
          await createSharedLink({ url: sharedUrl, title, folderId: folder.id, thumbnailUrl });
        } else if (model) {
          await requestSharedAiSummary({
            url: sharedUrl,
            // Drop a URL-shaped title so the AI generates a real one; keep a genuine
            // web/OG title.
            title: isUrlLikeTitle(title, sharedUrl) ? "" : title,
            folderId: folder.id,
            userProviderId: model.userProviderId,
            modelId: model.modelId,
            generateAction,
            thumbnailUrl,
          });
        }
        setSubmitting(null);
        setToastKey(null);
        setHasSucceeded(true);
      } catch {
        submitLockRef.current = false;
        setSubmitting(null);
        setToastKey(++nextToastKeyRef.current);
      }
    },
    [
      folder.id,
      generateAction,
      getThumbnailCandidates,
      isProviderOpen,
      model,
      phase,
      sharedUrl,
      title,
    ],
  );

  const handleSave = React.useCallback(() => void submit("save"), [submit]);
  const handleAiSave = React.useCallback(() => void submit("ai"), [submit]);

  const isInputLocked = submitting !== null || hasSucceeded;

  const handleOpenFolder = React.useCallback(() => {
    if (isProviderOpen) {
      setIsProviderOpen(false);
      return;
    }
    if (!isInputLocked) setStep("folder");
  }, [isInputLocked, isProviderOpen]);

  const handleOpenProviders = React.useCallback(() => {
    if (isProviderOpen) {
      setIsProviderOpen(false);
      return;
    }
    if (!isInputLocked && phase === "ready" && models.length > 0) setIsProviderOpen(true);
  }, [isInputLocked, isProviderOpen, models.length, phase]);

  const handleCloseProviders = React.useCallback(() => setIsProviderOpen(false), []);

  const handleProviderSelect = React.useCallback((option: ShareModelOption) => {
    setModel(option);
    setIsProviderOpen(false);
  }, []);

  const handleGenerateActionChange = React.useCallback(
    (value: boolean) => {
      if (isProviderOpen) {
        setIsProviderOpen(false);
        return;
      }
      if (!isInputLocked) setGenerateAction(value);
    },
    [isInputLocked, isProviderOpen],
  );

  const handleBack = React.useCallback(() => setStep("main"), []);

  const handleFolderSelect = React.useCallback((choice: ShareFolderChoice) => {
    setFolder(choice);
    setStep("main");
  }, []);

  const handleCreateFolder = React.useCallback(async (name: string) => {
    const created: Folder = {
      id: await createSharedFolder(name),
      name,
      isPublic: false,
      isShared: false,
      shareCounts: 0,
      linkCounts: 0,
      myLinkCounts: 0,
    };
    setFolders((current) => [created, ...current]);
    return toFolderChoice(created);
  }, []);

  const handleToastHide = React.useCallback((key: number) => {
    setToastKey((current) => (current === key ? null : current));
  }, []);

  const handleFinished = React.useCallback(() => close(), []);

  const handleDismiss = React.useCallback(() => close(), []);

  const setMeasuredHeight = React.useCallback((key: MeasuredStep, height: number) => {
    setMeasuredHeights((current) =>
      current[key] === height ? current : { ...current, [key]: height },
    );
  }, []);
  const handleMainHeight = React.useCallback(
    (height: number) => setMeasuredHeight("main", height),
    [setMeasuredHeight],
  );
  const handleNoticeHeight = React.useCallback(
    (height: number) => setMeasuredHeight("notice", height),
    [setMeasuredHeight],
  );

  const handleGoToLogin = React.useCallback(() => {
    // Deep-link straight to /login. An empty path crashes the extension's URL
    // builder ("".split("?") is empty, so pathComponents[0] is out of range),
    // which is why "로그인 하러가기" opened nothing. /login is a real route now.
    openHostApp(`login?sharedUrl=${encodeURIComponent(sharedUrl)}`);
    close();
  }, [sharedUrl]);

  const hasBottomInset = insets.bottom > 0;
  const paddingBottom = overlap > 0 ? 8 : hasBottomInset ? insets.bottom + 8 : 16;
  const folderStepHeight = React.useMemo(() => {
    const mineCount = folders.filter((entry) => !entry.isShared).length;
    const sharedCount = folders.length - mineCount;
    return getFolderStepHeight({
      mineCount,
      sharedCount,
      inputHeight: folderInputHeight,
      paddingBottom,
      maxHeight: overlap > 0 ? availableHeight : Math.min(availableHeight, DEFAULT_SHEET_HEIGHT),
    });
  }, [availableHeight, folderInputHeight, folders, overlap, paddingBottom]);
  const stepHeight = step === "folder" ? folderStepHeight : measuredHeights[step];
  const header = (
    <ShareLinkHeader
      domain={getSharedDomain(sharedUrl)}
      isThumbnailPending={!hasPreprocessedMeta && isPageFetching}
      thumbnailUri={thumbnailUri}
      title={title}
    />
  );

  if (phase === "invalid" || phase === "unauthenticated") {
    const isAuthNotice = phase === "unauthenticated";
    return (
      <ShareSheetFrame
        contentHeight={measuredHeights.notice}
        hasRoundedCorners={hasBottomInset}
        isCompleting={false}
        isDismissEnabled
        isReducedMotion={isReducedMotion}
        isSwipeEnabled
        onAvailableHeightChange={setAvailableHeight}
        onDismiss={handleDismiss}
      >
        <ShareStepLayer
          isReducedMotion={isReducedMotion}
          maxHeight={availableHeight}
          paddingBottom={paddingBottom}
          position={0}
          onHeightChange={handleNoticeHeight}
        >
          <ShareNotice
            actionLabel={isAuthNotice ? "로그인 하러가기" : "닫기"}
            actionTone={isAuthNotice ? "solid" : "outline"}
            icon={isAuthNotice ? LogIn : Link2Off}
            message={
              isAuthNotice ? "로그인을 먼저 해주세요" : "북마크 가능한 웹페이지 url이 아니에요"
            }
            onAction={isAuthNotice ? handleGoToLogin : handleDismiss}
          />
        </ShareStepLayer>
      </ShareSheetFrame>
    );
  }

  return (
    <View
      ref={rootRef}
      className="flex-1"
      style={overlap > 0 ? { paddingTop: insets.top, paddingBottom: overlap } : undefined}
      onLayout={handleRootLayout}
    >
      <ShareSheetFrame
        contentHeight={stepHeight}
        hasRoundedCorners={hasBottomInset}
        isCompleting={hasSucceeded}
        isDismissEnabled={!isInputLocked}
        isReducedMotion={isReducedMotion}
        isSwipeEnabled={step === "main" && !isInputLocked && !isProviderOpen}
        overlay={hasSucceeded ? <ArchivedSuccess onFinished={handleFinished} /> : null}
        panRef={sheetPanRef}
        onAvailableHeightChange={setAvailableHeight}
        onBackdropPress={isProviderOpen ? handleCloseProviders : undefined}
        onDismiss={handleDismiss}
      >
        <ShareStepLayer
          isReducedMotion={isReducedMotion}
          maxHeight={availableHeight}
          paddingBottom={paddingBottom}
          position={getStepPosition("main", step)}
          testID="share-step-main"
          onHeightChange={handleMainHeight}
        >
          <ShareMainStep
            failureToast={
              toastKey === null ? null : (
                <ShareFailureToast
                  message={SAVE_FAILURE_MESSAGE}
                  sheetPanRef={sheetPanRef}
                  showKey={toastKey}
                  onHide={handleToastHide}
                />
              )
            }
            folder={folder}
            generateAction={generateAction}
            header={header}
            isLoading={phase === "loading"}
            isLocked={hasSucceeded}
            isProviderOpen={isProviderOpen}
            model={model}
            models={models}
            providerTriggerRef={providerTriggerRef}
            submitting={submitting}
            onAiSave={handleAiSave}
            onGenerateActionChange={handleGenerateActionChange}
            onOpenFolder={handleOpenFolder}
            onOpenProviders={handleOpenProviders}
            onSave={handleSave}
          />
        </ShareStepLayer>
        <ShareStepLayer
          height={folderStepHeight}
          isReducedMotion={isReducedMotion}
          maxHeight={availableHeight}
          paddingBottom={paddingBottom}
          position={getStepPosition("folder", step)}
          testID="share-step-folder"
        >
          <ShareFolderStep
            folders={folders}
            selectedFolderId={folder.id}
            onBack={handleBack}
            onCreate={handleCreateFolder}
            onInputHeightChange={setFolderInputHeight}
            onSelect={handleFolderSelect}
          />
        </ShareStepLayer>
        <ShareProviderPopover
          isOpen={isProviderOpen}
          models={models}
          selectedKey={model?.key ?? null}
          triggerRef={providerTriggerRef}
          onClose={handleCloseProviders}
          onSelect={handleProviderSelect}
        />
      </ShareSheetFrame>
    </View>
  );
}

export { ShareSheet };
