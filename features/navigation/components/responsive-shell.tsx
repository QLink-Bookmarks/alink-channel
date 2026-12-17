import * as React from "react";
import {
  AccessibilityInfo,
  Animated,
  type LayoutChangeEvent,
  type LayoutRectangle,
  Platform,
  type TextInput,
  View,
} from "react-native";

import { RouteErrorBoundary } from "@/components/error/route-error-boundary";
import { AppHeader } from "@/components/layout/app-header";
import { BrandHeader } from "@/components/layout/brand-header";
import { ListSearchField } from "@/components/layout/list-search-field";
import { Sheet } from "@/components/layout/sheet";
import { Topbar } from "@/components/layout/topbar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { IconButton, PressableHitSlopArea } from "@/components/ui/icon-button";
import { Kbd } from "@/components/ui/kbd";
import { LinearGradient } from "@/components/ui/linear-gradient";
import { Text } from "@/components/ui/text";
import { AnnouncementsHeaderAction } from "@/features/announcements/components/announcements-header-action";
import {
  CreateFolderDialog,
  type CreatedFolder,
} from "@/features/folders/components/create-folder-dialog";
import { FOLDER_SECTIONS_SHEET_TIMING } from "@/features/folders/hooks/use-section-accordion";
import { isHomeQuery } from "@/features/home/queries";
import { DetailPanel } from "@/features/links/components/detail-panel/detail-panel";
import {
  LinkCreateForm,
  type LinkCreateFormHandle,
} from "@/features/links/components/link-create-form";
import { NotificationBellButton } from "@/features/notifications/components/notification-bell-button";
import { SearchDialog } from "@/features/search/components/search-dialog";
import { cn } from "@/lib/utils";
import {
  type FolderSection,
  setFolderScrollOffset,
  useFolderNavigation,
} from "@/stores/folder-navigation";
import { useLinksSearchFocus } from "@/stores/home-search-focus";
import { requestLeave } from "@/stores/leave-guard";
import { useListSearch } from "@/stores/list-search";
import { useSearchDialog } from "@/stores/search-dialog";
import { useQueryClient } from "@tanstack/react-query";

import { useAddLinkSheet } from "../hooks/use-add-link-sheet";
import { useDocumentTitle } from "../hooks/use-document-title";
import { useLinkOverlayState } from "../hooks/use-link-overlay-state";
import { type ShellActions, ShellActionsContext } from "../hooks/use-shell-actions";
import { useShellRouteState } from "../hooks/use-shell-route-state";
import { useWideShellInsets } from "../hooks/use-wide-shell-insets";
import { isNewLinkShortcut, suppressNextTextInput } from "../lib/new-link-shortcut";
import { consumeReturnDestination } from "../lib/return-destination";
import { canOpenWideOverlayInPlace } from "../routes";
import { MobileBottomTabs } from "./mobile-bottom-tabs";
import { WideSidebarColumn } from "./wide-sidebar-column";

import { type Href, Redirect, useGlobalSearchParams, useRouter } from "expo-router";
import { Plus, Search, Settings } from "lucide-react-native";

function AddLinkHeaderButton({ onPress }: { onPress: () => void }) {
  return (
    <Button
      accessibilityLabel="새 링크"
      className="size-9 self-center rounded-xl p-0 active:opacity-90 web:hover:opacity-90"
      hitSlop={4}
      size="icon"
      variant="ghost"
      onPress={onPress}
    >
      <PressableHitSlopArea hitSlop={4} />
      <LinearGradient
        style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, borderRadius: 12 }}
        pointerEvents="none"
      />
      <View
        className="relative"
        pointerEvents="none"
      >
        <Icon
          as={Plus}
          size={16}
          className="text-primary-foreground"
        />
      </View>
    </Button>
  );
}

function ResponsiveShell({ children }: { children: React.ReactNode }) {
  const routeState = useShellRouteState();
  const queryClient = useQueryClient();
  const {
    folderQuery,
    setFolderQuery,
    todoQuery,
    setTodoQuery,
    folderSearchOpen,
    setFolderSearchOpen,
    todoSearchOpen,
    setTodoSearchOpen,
  } = useListSearch();
  const isFolderSearch = routeState.pathname === "/folders";
  const searchOpen = isFolderSearch ? folderSearchOpen : todoSearchOpen;
  const setSearchOpen = isFolderSearch ? setFolderSearchOpen : setTodoSearchOpen;
  const [searchMoving, setSearchMoving] = React.useState(false);
  const [reduceMotion, setReduceMotion] = React.useState(false);
  const searchProgress = React.useRef(new Animated.Value(searchOpen ? 1 : 0)).current;
  const searchInputRef = React.useRef<TextInput>(null);
  const searchButtonRef = React.useRef<View>(null);
  const searchRowRef = React.useRef<View>(null);
  const fieldLayoutRef = React.useRef<LayoutRectangle | null>(null);
  const iconLayoutRef = React.useRef<LayoutRectangle | null>(null);
  const originRef = React.useRef<{ x: number; y: number } | null>(null);
  const pendingOpenRef = React.useRef(false);
  const [motionGeometry, setMotionGeometry] = React.useState({ x: 0, y: 0, width: 0 });
  const geometryRef = React.useRef(motionGeometry);
  const searchOpenRef = React.useRef(searchOpen);
  searchOpenRef.current = searchOpen;
  const [startMotion, setStartMotion] = React.useState(false);
  React.useLayoutEffect(() => {
    const current = useListSearch.getState();
    const open =
      routeState.pathname === "/folders" ? current.folderSearchOpen : current.todoSearchOpen;
    searchProgress.setValue(open ? 1 : 0);
    setSearchMoving(false);
  }, [routeState.pathname, routeState.isWideView, searchProgress]);
  React.useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    return () => subscription.remove();
  }, []);
  React.useEffect(() => {
    if (!searchOpen || searchMoving) return;
    const frame = requestAnimationFrame(() => searchInputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [searchMoving, searchOpen]);
  React.useEffect(() => {
    if (!startMotion) return;
    setStartMotion(false);
    Animated.timing(searchProgress, {
      toValue: 1,
      duration: reduceMotion ? 0 : 240,
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished) {
        setSearchMoving(false);
      }
    });
  }, [reduceMotion, searchProgress, startMotion]);
  const updateMotionGeometry = React.useCallback(() => {
    const field = fieldLayoutRef.current;
    const icon = iconLayoutRef.current;
    const row = searchRowRef.current;
    const button = searchButtonRef.current;
    if (!field || !icon || !row || !button) return;
    row.measureInWindow((rowX, rowY) => {
      const applyOrigin = (origin: { x: number; y: number }) => {
        const geometry = {
          x: rowX + field.x + icon.x + icon.width / 2 - origin.x,
          y: rowY + field.y + icon.y + icon.height / 2 - origin.y,
          width: field.width,
        };
        geometryRef.current = geometry;
        setMotionGeometry(geometry);
        if (pendingOpenRef.current) {
          pendingOpenRef.current = false;
          setStartMotion(true);
        }
      };
      if (pendingOpenRef.current && originRef.current) applyOrigin(originRef.current);
      else
        button.measureInWindow((x, y, width, height) => {
          const previous = searchOpenRef.current ? geometryRef.current : { x: 0, y: 0 };
          originRef.current = { x: x + width / 2 - previous.x, y: y + height / 2 - previous.y };
          applyOrigin(originRef.current);
        });
    });
  }, []);
  const handleFieldLayout = React.useCallback(
    (event: LayoutChangeEvent) => {
      fieldLayoutRef.current = event.nativeEvent.layout;
      updateMotionGeometry();
    },
    [updateMotionGeometry],
  );
  const handleIconLayout = React.useCallback(
    (event: LayoutChangeEvent) => {
      iconLayoutRef.current = event.nativeEvent.layout;
      updateMotionGeometry();
    },
    [updateMotionGeometry],
  );
  const handleOpenListSearch = React.useCallback(() => {
    const button = searchButtonRef.current;
    if (!button) return;
    button.measureInWindow((x, y, width, height) => {
      originRef.current = { x: x + width / 2, y: y + height / 2 };
      fieldLayoutRef.current = null;
      iconLayoutRef.current = null;
      pendingOpenRef.current = true;
      setSearchMoving(true);
      setSearchOpen(true);
    });
  }, [setSearchOpen]);
  const handleCloseListSearch = React.useCallback(() => {
    (routeState.pathname === "/folders" ? setFolderQuery : setTodoQuery)("");
    setSearchMoving(true);
    Animated.timing(searchProgress, {
      toValue: 0,
      duration: reduceMotion ? 0 : 200,
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished) {
        setSearchMoving(false);
        setSearchOpen(false);
        requestAnimationFrame(() => {
          (searchButtonRef.current as unknown as { focus?: () => void } | null)?.focus?.();
        });
      }
    });
  }, [
    reduceMotion,
    routeState.pathname,
    searchProgress,
    setFolderQuery,
    setTodoQuery,
    setSearchOpen,
  ]);
  useDocumentTitle(true);
  const router = useRouter();
  const wideInsets = useWideShellInsets();
  const {
    close: closeAddLinkSheet,
    handleOpenChange: handleAddLinkSheetOpenChange,
    isOpen: isAddLinkSheetOpen,
    open: openAddLinkSheet,
  } = useAddLinkSheet();
  const isSearchDialogOpen = useSearchDialog((state) => state.isOpen);
  const searchDialogMode = useSearchDialog((state) => state.mode);
  const searchDialogInitialQuery = useSearchDialog((state) => state.initialQuery);
  const openSearchDialog = useSearchDialog((state) => state.open);
  const setSearchDialogOpen = useSearchDialog((state) => state.setOpen);
  const [isAddLinkDialogOpen, setIsAddLinkDialogOpen] = React.useState(false);
  const [addLinkFormKey, setAddLinkFormKey] = React.useState(0);
  const [isAddLinkSheetSubStep, setIsAddLinkSheetSubStep] = React.useState(false);
  const [isCreateFolderOpen, setIsCreateFolderOpen] = React.useState(false);
  const [createFolderSection, setCreateFolderSection] = React.useState<FolderSection>("mine");
  const [sidebarFolderListKey, setSidebarFolderListKey] = React.useState(0);
  const [hasOpenedAddLinkSheet, setHasOpenedAddLinkSheet] = React.useState(false);
  const [pendingMobileLinkId, setPendingMobileLinkId] = React.useState<number | null>(null);
  const [sharedLinkUrl, setSharedLinkUrl] = React.useState<string | null>(null);
  const wasAddLinkOpenRef = React.useRef(false);
  const addLinkFormRef = React.useRef<LinkCreateFormHandle>(null);
  const { linkUrl: linkUrlParam, pendingShareUrl } = useGlobalSearchParams<{
    linkUrl?: string;
    pendingShareUrl?: string;
  }>();
  const returnAfterShareRef = React.useRef(false);
  const openFolderSection = useFolderNavigation((state) => state.openSectionOn);
  const isAnnouncementsListRoute = routeState.pathname === "/announcements";
  const isResourceDetailRoute = /^\/(folders|links)\/[^/]+$/.test(routeState.pathname);
  const { detail, error, handleOpenChange, isLoading, isOpen, notFound } = useLinkOverlayState({
    isWideView: routeState.isWideView,
    overlayBaseHref: routeState.overlayBaseHref,
    overlayLinkId: isResourceDetailRoute ? undefined : routeState.overlayLinkId,
  });
  // Closing the detail asks first while its action editor holds unsaved edits.
  const handleOverlayOpenChange = React.useCallback(
    (open: boolean) => {
      if (open) {
        handleOpenChange(true);
        return;
      }
      requestLeave(() => handleOpenChange(false));
    },
    [handleOpenChange],
  );

  const lastPathnameRef = React.useRef(routeState.pathname);
  React.useEffect(() => {
    if (lastPathnameRef.current === routeState.pathname) {
      return;
    }
    lastPathnameRef.current = routeState.pathname;
    setIsAddLinkDialogOpen(false);
  }, [routeState.pathname]);

  React.useEffect(() => {
    const url = (pendingShareUrl || linkUrlParam)?.trim();
    if (!url) {
      return;
    }
    setSharedLinkUrl(url);
    returnAfterShareRef.current = Boolean(pendingShareUrl);
    if (routeState.isWideView) {
      setAddLinkFormKey((key) => key + 1);
      setIsAddLinkDialogOpen(true);
    } else {
      setHasOpenedAddLinkSheet(true);
      openAddLinkSheet();
    }
    router.setParams(pendingShareUrl ? { pendingShareUrl: undefined } : { linkUrl: undefined });
  }, [linkUrlParam, openAddLinkSheet, pendingShareUrl, routeState.isWideView, router]);

  React.useEffect(() => {
    // Only clear the shared URL on the open -> closed transition. Clearing whenever
    // both are closed races with the open sequence above: when linkUrlParam arrives the
    // open state has not flipped to true yet, so this would wipe the URL we just set
    // before the add-link form can read it.
    const isAddLinkOpen = isAddLinkDialogOpen || isAddLinkSheetOpen;
    if (wasAddLinkOpenRef.current && !isAddLinkOpen) {
      setSharedLinkUrl(null);
      if (returnAfterShareRef.current) {
        returnAfterShareRef.current = false;
        const destination = consumeReturnDestination();
        if (destination) router.replace(destination as Href);
      }
    }
    wasAddLinkOpenRef.current = isAddLinkOpen;
  }, [isAddLinkDialogOpen, isAddLinkSheetOpen, router]);

  const handleBack = React.useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/home" as Href);
  }, [router]);

  const handleWideSearchPress = React.useCallback(() => {
    openSearchDialog({ mode: "link" });
  }, [openSearchDialog]);

  const handleSearchSelectLink = React.useCallback(
    (id: number) => {
      requestLeave(() => {
        if (canOpenWideOverlayInPlace(routeState.pathname)) {
          router.replace(`${routeState.pathname}?linkId=${id}` as Href);
          return;
        }
        router.replace(`/links?linkId=${id}` as Href);
      });
    },
    [routeState.pathname, router],
  );

  const handleWideAddLinkPress = React.useCallback(() => {
    setIsAddLinkDialogOpen(true);
  }, []);

  // A user close (×, Esc, outside) asks the form first; it confirms when it holds input.
  const handleWideAddLinkDialogOpenChange = React.useCallback((open: boolean) => {
    if (!open && addLinkFormRef.current?.requestClose() === false) {
      return;
    }
    setIsAddLinkDialogOpen(open);
  }, []);

  const handleAddLinkSheetCloseRequest = React.useCallback(
    () => addLinkFormRef.current?.requestClose() ?? true,
    [],
  );

  const requestLinksSearchFocus = useLinksSearchFocus((state) => state.requestFocus);
  const handleMobileSearchPress = React.useCallback(() => {
    if (routeState.pathname !== "/links") {
      router.replace("/links" as Href);
    }
    requestLinksSearchFocus();
  }, [requestLinksSearchFocus, routeState.pathname, router]);

  const handleNotificationsPress = React.useCallback(() => {
    router.push("/notifications" as Href);
  }, [router]);

  const handleWideNavigate = React.useCallback(
    (href: string) => {
      if (process.env.EXPO_OS === "web" && href === "/home") {
        void queryClient.invalidateQueries({ predicate: isHomeQuery }, { cancelRefetch: false });
      }
      router.replace(href as Href);
    },
    [queryClient, router],
  );

  const handleWideAddFolderPress = React.useCallback((section: FolderSection) => {
    setCreateFolderSection(section);
    setIsCreateFolderOpen(true);
  }, []);

  const handleWideFolderCreated = React.useCallback(
    (folder: CreatedFolder) => {
      const section: FolderSection = folder.isShared ? "shared" : "mine";
      setFolderScrollOffset("sidebar", section, 0);
      openFolderSection("sidebar", section);
      setSidebarFolderListKey((key) => key + 1);
    },
    [openFolderSection],
  );

  const handleProfilePress = React.useCallback(() => {
    router.push("/settings" as Href);
  }, [router]);

  const handleMobileAddLinkPress = React.useCallback(() => {
    setHasOpenedAddLinkSheet(true);
    openAddLinkSheet();
  }, [openAddLinkSheet]);

  const shellActions = React.useMemo<ShellActions>(
    () => ({ openNewLink: handleMobileAddLinkPress }),
    [handleMobileAddLinkPress],
  );

  const handleWideLinkSaved = React.useCallback(
    (id: number) => {
      setIsAddLinkDialogOpen(false);

      if (canOpenWideOverlayInPlace(routeState.pathname)) {
        router.replace(`${routeState.pathname}?linkId=${id}` as Href);
        return;
      }

      router.replace(`/links?linkId=${id}` as Href);
    },
    [routeState.pathname, router],
  );

  const handleMobileLinkSaved = React.useCallback(
    (id: number) => {
      setPendingMobileLinkId(id);
      closeAddLinkSheet();
    },
    [closeAddLinkSheet],
  );

  const isSettingsRoute = routeState.pathname.startsWith("/settings");

  React.useEffect(() => {
    if (!routeState.isWideView || Platform.OS !== "web") {
      return;
    }

    const handleWideKeyboardShortcut = (event: KeyboardEvent) => {
      const key = event.key?.toLowerCase();
      const isMetaOrCtrlK = (event.metaKey || event.ctrlKey) && key === "k";

      if (isMetaOrCtrlK) {
        event.preventDefault();
        openSearchDialog({ mode: "link" });
        return;
      }

      if (isNewLinkShortcut(event)) {
        event.preventDefault();
        suppressNextTextInput(window);
        setSearchDialogOpen(false);
        setIsAddLinkDialogOpen(true);
      }
    };

    window.addEventListener("keydown", handleWideKeyboardShortcut, true);

    return () => {
      window.removeEventListener("keydown", handleWideKeyboardShortcut, true);
    };
  }, [openSearchDialog, routeState.isWideView, setSearchDialogOpen]);

  React.useEffect(() => {
    if (routeState.isWideView) {
      setHasOpenedAddLinkSheet(false);
      closeAddLinkSheet();
      return;
    }

    const canKeepSheetOpen =
      routeState.pathname === "/home" ||
      routeState.pathname === "/links" ||
      routeState.pathname === "/folders" ||
      routeState.pathname === "/todos" ||
      routeState.pathname === "/qr-scan" ||
      routeState.pathname.startsWith("/folders/");

    if (!canKeepSheetOpen && isAddLinkSheetOpen) {
      closeAddLinkSheet();
    }
  }, [closeAddLinkSheet, isAddLinkSheetOpen, routeState.isWideView, routeState.pathname]);

  React.useEffect(() => {
    if (routeState.isWideView || isAddLinkSheetOpen || pendingMobileLinkId == null) {
      return;
    }

    const href = `/links/${pendingMobileLinkId}` as Href;
    if (routeState.pathname === "/links") {
      router.push(href);
    } else {
      router.replace(href);
    }
    setPendingMobileLinkId(null);
  }, [isAddLinkSheetOpen, pendingMobileLinkId, routeState.isWideView, routeState.pathname, router]);

  // While redirecting, the shell root stays in the same fragment slot (hidden, not unmounted) so the
  // route Slot is never remounted and keeps its navigation state. {redirect} renders last so its
  // replace runs after the hidden route screens' own Redirects (route-screens.tsx); rendering it
  // first lets those win and lands on /home again.
  const { redirectHref } = routeState;
  const redirectCover = redirectHref ? <View className="flex-1 bg-background" /> : null;
  const redirect = redirectHref ? (
    <Redirect
      key={redirectHref}
      href={redirectHref as Href}
    />
  ) : null;
  const isHome = routeState.pathname === "/home";
  const isLinks = routeState.pathname === "/links";
  const showAddLinkHeaderButton = isHome || isLinks;

  if (routeState.isWideView) {
    return (
      <>
        {redirectCover}
        <View className={cn("flex-1 flex-row bg-background", redirectHref && "hidden")}>
          <WideSidebarColumn
            activeKey={routeState.wideSidebarKey}
            folderListKey={sidebarFolderListKey}
            isOverlayOpen={Boolean(routeState.overlayLinkId)}
            pathname={routeState.pathname}
            onAddFolderPress={handleWideAddFolderPress}
            onAddLinkPress={handleWideAddLinkPress}
            onNavigate={handleWideNavigate}
            onOverlayDismiss={() => handleOverlayOpenChange(false)}
            onProfilePress={handleProfilePress}
          />

          <View
            className="flex-1 bg-background"
            style={{ paddingTop: wideInsets.top, paddingBottom: wideInsets.bottom }}
          >
            <Topbar
              testID="wide-app-header"
              className="flex"
              placeholder="링크 · 요약 · 태그 검색…"
              variant="default"
              searchReadOnly
              searchLeftSlot={
                <Icon
                  as={Search}
                  size={16}
                  className="text-muted-foreground"
                />
              }
              searchRightSlot={<Kbd size="sm">⌘/Ctrl + K</Kbd>}
              onSearchPress={handleWideSearchPress}
              actions={
                <>
                  {isAnnouncementsListRoute ? <AnnouncementsHeaderAction mode="wide" /> : null}
                  <NotificationBellButton
                    size="sm"
                    onPress={handleNotificationsPress}
                  />
                  <IconButton
                    accessibilityLabel="설정"
                    hitSlop={4}
                    icon={Settings}
                    size="sm"
                    variant="ghost"
                    active={isSettingsRoute}
                    onPress={() => router.replace("/settings" as Href)}
                  />
                  {showAddLinkHeaderButton ? (
                    <AddLinkHeaderButton onPress={handleWideAddLinkPress} />
                  ) : null}
                </>
              }
            />
            <View
              className="relative flex-1"
              role="main"
            >
              <RouteErrorBoundary resetKeys={[routeState.pathname]}>{children}</RouteErrorBoundary>
            </View>
          </View>

          {detail ? (
            <DetailPanel
              detail={detail}
              error={error}
              isLoading={isLoading}
              mode="overlay"
              open={isOpen}
              onDeleted={() => handleOpenChange(false)}
              onOpenChange={handleOverlayOpenChange}
            />
          ) : isOpen ? (
            <DetailPanel
              error={error}
              notFound={notFound}
              isLoading={isLoading}
              mode="overlay"
              open={isOpen}
              onDeleted={() => handleOpenChange(false)}
              onOpenChange={handleOverlayOpenChange}
            />
          ) : null}

          <SearchDialog
            open={isSearchDialogOpen}
            mode={searchDialogMode}
            initialQuery={searchDialogInitialQuery}
            onOpenChange={setSearchDialogOpen}
            onSelectLink={handleSearchSelectLink}
          />

          <CreateFolderDialog
            mode="wide"
            open={isCreateFolderOpen}
            defaultShared={createFolderSection === "shared"}
            onCreated={handleWideFolderCreated}
            onOpenChange={setIsCreateFolderOpen}
          />

          <Dialog
            open={isAddLinkDialogOpen}
            onOpenChange={handleWideAddLinkDialogOpenChange}
          >
            <DialogContent className="max-h-[80vh] w-[720px] max-w-[90vw] gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-[720px]">
              <DialogHeader className="flex-row items-center gap-3 border-b border-border px-8 py-6">
                <Text className="text-2xl font-normal text-muted-foreground">+</Text>
                <DialogTitle className="text-xl">새 링크 추가</DialogTitle>
              </DialogHeader>
              <RouteErrorBoundary
                key={addLinkFormKey}
                className="mx-8 my-6"
                description="링크 추가 시트를 다시 열어 시도해주세요."
                resetKeys={[isAddLinkDialogOpen]}
                title="링크 추가 화면을 불러오지 못했어요"
                onClose={() => setIsAddLinkDialogOpen(false)}
              >
                <LinkCreateForm
                  ref={addLinkFormRef}
                  mode="wide"
                  open={isAddLinkDialogOpen}
                  initialUrl={sharedLinkUrl ?? undefined}
                  onCancel={() => setIsAddLinkDialogOpen(false)}
                  onSaved={handleWideLinkSaved}
                />
              </RouteErrorBoundary>
            </DialogContent>
          </Dialog>
        </View>
        {redirect}
      </>
    );
  }

  const isMobileListSearch = routeState.pathname === "/folders" || routeState.pathname === "/todos";

  return (
    <>
      {redirectCover}
      <View className={cn("flex-1 bg-background", redirectHref && "hidden")}>
        {isResourceDetailRoute ? null : (
          <AppHeader
            back={!isHome && routeState.showBackButton}
            onBack={handleBack}
            className={isHome ? "web:max-[260px]:gap-0 web:max-[260px]:px-2" : undefined}
            leftSlot={
              isHome ? (
                <BrandHeader className="px-0 pt-0 web:max-[260px]:[&>*]:text-xl" />
              ) : undefined
            }
            rightSlot={
              showAddLinkHeaderButton ? (
                <View className="flex-row items-center gap-2">
                  <IconButton
                    accessibilityLabel="검색"
                    hitSlop={4}
                    icon={Search}
                    size="sm"
                    variant="ghost"
                    onPress={handleMobileSearchPress}
                  />
                  {isHome ? (
                    <NotificationBellButton
                      size="sm"
                      onPress={handleNotificationsPress}
                    />
                  ) : null}
                  <AddLinkHeaderButton onPress={handleMobileAddLinkPress} />
                </View>
              ) : isMobileListSearch ? (
                <Animated.View
                  aria-hidden={searchOpen}
                  pointerEvents={searchOpen ? "none" : "auto"}
                  style={{
                    opacity: searchOpen && !searchMoving ? 0 : 1,
                    transform: [
                      {
                        translateX: searchProgress.interpolate({
                          inputRange: [0, 0.55, 1],
                          outputRange: [0, motionGeometry.x, motionGeometry.x],
                        }),
                      },
                      {
                        translateY: searchProgress.interpolate({
                          inputRange: [0, 0.55, 1],
                          outputRange: [0, motionGeometry.y, motionGeometry.y],
                        }),
                      },
                    ],
                  }}
                >
                  <IconButton
                    ref={searchButtonRef}
                    tabIndex={searchOpen ? -1 : 0}
                    accessibilityLabel={isFolderSearch ? "폴더 검색" : "액션 검색"}
                    hitSlop={4}
                    icon={Search}
                    size="sm"
                    variant="ghost"
                    onPress={handleOpenListSearch}
                  />
                </Animated.View>
              ) : isAnnouncementsListRoute ? (
                <AnnouncementsHeaderAction mode="mobile" />
              ) : undefined
            }
            title={isHome ? undefined : routeState.routeTitle}
          />
        )}
        {isMobileListSearch && searchOpen ? (
          <Animated.View
            ref={searchRowRef}
            testID="mobile-list-search-row"
            className="overflow-hidden"
            style={{
              height: searchProgress.interpolate({
                inputRange: [0, 0.55, 1],
                outputRange: [0, 0, 60],
              }),
              paddingTop: 8,
              paddingBottom: 8,
              paddingHorizontal: 16,
            }}
          >
            <Animated.View
              onLayout={handleFieldLayout}
              style={{
                height: 44,
                flexShrink: 0,
                opacity: searchProgress.interpolate({
                  inputRange: [0, 0.55, 1],
                  outputRange: [0, 0, 1],
                }),
                transform: [
                  {
                    translateX: searchProgress.interpolate({
                      inputRange: [0, 0.55, 1],
                      outputRange: [-motionGeometry.width * 0.45, -motionGeometry.width * 0.45, 0],
                    }),
                  },
                  {
                    scaleX: searchProgress.interpolate({
                      inputRange: [0, 0.55, 1],
                      outputRange: [0.1, 0.1, 1],
                    }),
                  },
                ],
              }}
            >
              <ListSearchField
                hideIcon={searchMoving}
                onIconLayout={handleIconLayout}
                inputRef={searchInputRef}
                placeholder={isFolderSearch ? "폴더 검색" : "액션 검색"}
                value={isFolderSearch ? folderQuery : todoQuery}
                onChange={isFolderSearch ? setFolderQuery : setTodoQuery}
                onClose={handleCloseListSearch}
              />
            </Animated.View>
          </Animated.View>
        ) : null}
        <View
          className="flex-1"
          role="main"
        >
          <ShellActionsContext value={shellActions}>
            <RouteErrorBoundary resetKeys={[routeState.pathname]}>{children}</RouteErrorBoundary>
          </ShellActionsContext>
        </View>
        <MobileBottomTabs
          activeTab={routeState.mobileTabKey}
          onNavigate={router.replace}
        />
        {hasOpenedAddLinkSheet && isAddLinkSheetOpen ? (
          <Sheet
            open={isAddLinkSheetOpen}
            fullHeight
            fixedHeader
            hideCloseButton={isAddLinkSheetSubStep}
            resizeTiming={FOLDER_SECTIONS_SHEET_TIMING}
            onCloseRequest={handleAddLinkSheetCloseRequest}
            onOpenChange={handleAddLinkSheetOpenChange}
          >
            <RouteErrorBoundary
              description="시트를 닫고 다시 열어 시도해주세요."
              resetKeys={[isAddLinkSheetOpen]}
              title="링크 추가 시트를 불러오지 못했어요"
              onClose={closeAddLinkSheet}
            >
              <LinkCreateForm
                ref={addLinkFormRef}
                mode="mobile"
                open={isAddLinkSheetOpen}
                initialUrl={sharedLinkUrl ?? undefined}
                onCancel={closeAddLinkSheet}
                onMobileSubStepChange={setIsAddLinkSheetSubStep}
                onSaved={handleMobileLinkSaved}
              />
            </RouteErrorBoundary>
          </Sheet>
        ) : null}
      </View>
      {redirect}
    </>
  );
}

export { ResponsiveShell };
