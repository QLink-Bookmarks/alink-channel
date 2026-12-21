import * as React from "react";
import { Keyboard, type LayoutChangeEvent, ScrollView, View } from "react-native";

import {
  DEFAULT_FOLDER_EMOJI,
  FolderPickerRow,
  getFolderLabel,
} from "@/features/folders/components/folder-picker-row";
import { FOLDER_SECTION_LABELS } from "@/features/folders/components/folder-section-header";
import { FolderSectionLocalList } from "@/features/folders/components/folder-section-list";
import {
  type FolderSectionDefinition,
  type FolderSectionListSlotProps,
  FolderSectionsView,
} from "@/features/folders/components/folder-sections-view";
import { NestedListBoundary } from "@/features/folders/components/nested-list-boundary";
import type { Folder } from "@/features/folders/types";
import type { FolderSection } from "@/stores/folder-navigation";

import { isDuplicateFolderError } from "./share-api";
import { ShareFolderInput } from "./share-folder-input";
import {
  CREATE_FOLDER_FAILURE,
  DUPLICATE_FOLDER_NAME,
  type ShareFolderChoice,
  UNCATEGORIZED_CHOICE,
  toFolderChoice,
} from "./share-options";
import { FOLDER_INPUT_ROW_HEIGHT } from "./share-sheet-height";
import { ShareStepNav } from "./share-step-nav";

type ShareFolderStepProps = {
  folders: Folder[];
  selectedFolderId: number | null;
  onCreate: (name: string) => Promise<ShareFolderChoice>;
  onInputHeightChange: (height: number) => void;
  onSelect: (folder: ShareFolderChoice) => void;
  onBack: () => void;
};

type FolderDraft = { name: string; error: string | null };
type ShareFolderSection = FolderSectionDefinition<FolderSection, Folder>;

function getRowKey(folder: Folder) {
  return String(folder.id);
}

function buildSections(folders: Folder[]): ShareFolderSection[] {
  const mine = folders.filter((folder) => !folder.isShared);
  const shared = folders.filter((folder) => folder.isShared);
  const sections: ShareFolderSection[] = [
    { key: "mine", label: FOLDER_SECTION_LABELS.mine, rows: mine, canAdd: true },
  ];
  if (shared.length > 0) {
    sections.push({
      key: "shared",
      label: FOLDER_SECTION_LABELS.shared,
      rows: shared,
      canAdd: false,
    });
  }
  return sections;
}

function ShareFolderStep({
  folders,
  selectedFolderId,
  onCreate,
  onInputHeightChange,
  onSelect,
  onBack,
}: ShareFolderStepProps) {
  const sections = React.useMemo(() => buildSections(folders), [folders]);
  const [openSection, setOpenSection] = React.useState<FolderSection | null>("mine");
  const [draft, setDraft] = React.useState<FolderDraft | null>(null);
  const [isCreating, setIsCreating] = React.useState(false);
  const draftRef = React.useRef<FolderDraft | null>(null);
  const creatingRef = React.useRef(false);
  const inputListRef = React.useRef<ScrollView>(null);

  const updateDraft = React.useCallback((next: FolderDraft | null) => {
    draftRef.current = next;
    setDraft(next);
  }, []);

  const handleCancel = React.useCallback(() => {
    if (!draftRef.current) {
      return;
    }
    updateDraft(null);
    onInputHeightChange(0);
    Keyboard.dismiss();
  }, [onInputHeightChange, updateDraft]);

  function handleAdd() {
    if (draftRef.current) {
      handleCancel();
      return;
    }
    setOpenSection("mine");
    updateDraft({ name: "", error: null });
    onInputHeightChange(FOLDER_INPUT_ROW_HEIGHT);
  }

  function handleToggle(section: FolderSection) {
    handleCancel();
    setOpenSection((current) => (current === section ? null : section));
  }

  function handleBack() {
    handleCancel();
    onBack();
  }

  const handleSelect = React.useCallback(
    (choice: ShareFolderChoice) => {
      handleCancel();
      onSelect(choice);
    },
    [handleCancel, onSelect],
  );

  function handleChangeName(name: string) {
    if (!draftRef.current || draftRef.current.name === name) {
      return;
    }
    updateDraft({ name, error: null });
    onInputHeightChange(FOLDER_INPUT_ROW_HEIGHT);
  }

  async function handleCreate(name?: string) {
    if (creatingRef.current) {
      return;
    }
    if (name !== undefined) {
      handleChangeName(name);
    }
    const current = draftRef.current;
    const trimmed = current?.name.trim();
    if (!current || !trimmed) {
      return;
    }
    const submittedDraft = { name: current.name, error: null };
    updateDraft(submittedDraft);
    onInputHeightChange(FOLDER_INPUT_ROW_HEIGHT);
    creatingRef.current = true;
    setIsCreating(true);
    try {
      const choice = await onCreate(trimmed);
      if (draftRef.current === submittedDraft) {
        handleSelect(choice);
      }
    } catch (error) {
      if (draftRef.current === submittedDraft) {
        updateDraft({
          name: current.name,
          error: isDuplicateFolderError(error) ? DUPLICATE_FOLDER_NAME : CREATE_FOLDER_FAILURE,
        });
        inputListRef.current?.scrollTo({ y: 0, animated: false });
      }
    } finally {
      creatingRef.current = false;
      setIsCreating(false);
    }
  }

  function handleInputLayout({ nativeEvent }: LayoutChangeEvent) {
    if (draftRef.current) {
      onInputHeightChange(nativeEvent.layout.height);
    }
  }

  const renderRow = React.useCallback(
    (folder: Folder) => (
      <FolderPickerRow
        accessibilityLabel={getFolderLabel(folder)}
        emoji={folder.emoji ?? DEFAULT_FOLDER_EMOJI}
        isLarge
        label={folder.name}
        selected={selectedFolderId === folder.id}
        onPress={() => handleSelect(toFolderChoice(folder))}
      />
    ),
    [handleSelect, selectedFolderId],
  );

  function renderList(section: ShareFolderSection, slot: FolderSectionListSlotProps<Folder>) {
    if (section.key === "mine" && draft) {
      return (
        <ScrollView
          ref={inputListRef}
          accessibilityLabel="내 폴더 목록"
          className="min-h-0 shrink grow-0"
          contentContainerClassName="gap-0.5 px-3 pb-2.5 pt-0.5"
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="always"
          showsVerticalScrollIndicator={false}
        >
          <ShareFolderInput
            error={draft.error}
            isCreating={isCreating}
            name={draft.name}
            onChangeName={handleChangeName}
            onLayout={handleInputLayout}
            onSubmit={(name) => void handleCreate(name)}
          />
          {section.rows.map((folder) => (
            <React.Fragment key={folder.id}>{slot.renderRow(folder)}</React.Fragment>
          ))}
        </ScrollView>
      );
    }

    return (
      <FolderSectionLocalList
        {...slot}
        extraData={selectedFolderId}
        getRowKey={getRowKey}
        label={section.label}
        rows={section.rows}
        size="large"
      />
    );
  }

  return (
    <View className="min-h-0 flex-1">
      <ShareStepNav
        title="폴더 선택"
        onBack={handleBack}
      />
      <View
        aria-label="폴더 선택"
        className="-mx-3 min-h-0 flex-1 gap-1.5"
        role="radiogroup"
      >
        <View className="px-3">
          <FolderPickerRow
            emoji={UNCATEGORIZED_CHOICE.emoji}
            isLarge
            label={UNCATEGORIZED_CHOICE.name}
            selected={selectedFolderId === null}
            onPress={() => handleSelect(UNCATEGORIZED_CHOICE)}
          />
        </View>
        <NestedListBoundary>
          <FolderSectionsView
            availableHeight="container"
            className="min-h-0 flex-1"
            hasLeadingDivider
            openSection={openSection}
            sections={sections}
            size="large"
            tone="surface"
            renderList={renderList}
            renderRow={renderRow}
            onAddPress={handleAdd}
            onToggle={handleToggle}
          />
        </NestedListBoundary>
      </View>
    </View>
  );
}

export { ShareFolderStep };
