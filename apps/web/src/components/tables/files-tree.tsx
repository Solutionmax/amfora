"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { IconChevronDown, IconChevronRight, IconFolder, IconFolderOpen } from "@tabler/icons-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { FileItem } from "@/http/endpoints/files/types";
import type { FolderItem } from "@/http/endpoints/folders/types";
import { cn } from "@/lib/utils";
import { getFileIcon } from "@/utils/file-icons";
import { partlySelected, toggleItem, withContents } from "./tree-selection";

export interface TreeFile {
  id: string;
  name: string;
  type: "file";
  size?: number;
  parentId: string | null;
}

export interface TreeFolder {
  id: string;
  name: string;
  type: "folder";
  parentId: string | null;
  totalSize?: string;
}

export type TreeItem = TreeFile | TreeFolder;

export interface FileTreeProps {
  files: FileItem[];
  folders: FolderItem[];
  selectedItems: string[];
  onSelectionChange: (selectedIds: string[]) => void;
  showFiles?: boolean;
  showFolders?: boolean;
  className?: string;
  maxHeight?: string;
  singleSelection?: boolean;
  useRadioButtons?: boolean;
  useCheckboxAsRadio?: boolean;
  searchQuery?: string;
  autoExpandToItem?: string | null;
}

interface TreeNode {
  item: TreeItem;
  children: TreeNode[];
  level: number;
}

interface TreeNodeProps {
  node: TreeNode;
  isExpanded: boolean;
  onToggleExpand: (nodeId: string) => void;
  onToggleSelect: (nodeId: string) => void;
  expandedFolders: Set<string>;
  selectedSet: Set<string>;
  partlySelectedSet: Set<string>;
  showFiles: boolean;
  showFolders: boolean;
  singleSelection?: boolean;
  useRadioButtons?: boolean;
  useCheckboxAsRadio?: boolean;
}

function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

function TreeNodeComponent({
  node,
  isExpanded,
  onToggleExpand,
  onToggleSelect,
  expandedFolders,
  selectedSet,
  partlySelectedSet,
  showFiles,
  showFolders,
  singleSelection = false,
  useRadioButtons = false,
  useCheckboxAsRadio = false,
}: TreeNodeProps) {
  const { item, children, level } = node;
  const isFolder = item.type === "folder";
  const hasChildren = children.length > 0;
  const isSelected = selectedSet.has(item.id);
  const inputId = useId();
  const shouldShow = (isFolder && showFolders) || (!isFolder && showFiles);

  if (!shouldShow) return null;

  const paddingLeft = level * 20 + 8;

  return (
    <div>
      <div
        className={cn(
          "flex items-center gap-2 py-1 px-2 hover:bg-muted/50 rounded-sm w-full min-w-0",
          isSelected && "bg-muted"
        )}
        style={{ paddingLeft }}
      >
        <div className="w-4 h-4 flex items-center justify-center flex-shrink-0">
          {isFolder && hasChildren && (
            <Button
              variant="ghost"
              size="sm"
              className="h-4 w-4 p-0"
              aria-label={item.name}
              aria-expanded={isExpanded}
              onClick={() => onToggleExpand(item.id)}
            >
              {isExpanded ? <IconChevronDown className="h-3 w-3" /> : <IconChevronRight className="h-3 w-3" />}
            </Button>
          )}
        </div>

        {useRadioButtons ? (
          <input
            id={inputId}
            type="radio"
            name="tree-selection"
            checked={isSelected}
            onChange={() => onToggleSelect(item.id)}
            className="flex-shrink-0"
          />
        ) : (
          <Checkbox
            id={inputId}
            checked={!isSelected && partlySelectedSet.has(item.id) ? "indeterminate" : isSelected}
            onCheckedChange={() => onToggleSelect(item.id)}
            className="flex-shrink-0"
          />
        )}

        <label htmlFor={inputId} className="flex cursor-pointer items-center gap-2 flex-1 min-w-0 overflow-hidden">
          {isFolder ? (
            isExpanded ? (
              <IconFolderOpen className="h-4 w-4 flex-shrink-0 text-primary" />
            ) : (
              <IconFolder className="h-4 w-4 flex-shrink-0 text-primary" />
            )
          ) : (
            (() => {
              const { icon: FileIcon, color } = getFileIcon(item.name);
              return <FileIcon className={`h-4 w-4 flex-shrink-0 ${color}`} />;
            })()
          )}

          <span className="truncate text-sm">{item.name}</span>

          {!isFolder && item.size && (
            <span className="text-xs text-muted-foreground flex-shrink-0">({formatFileSize(item.size)})</span>
          )}

          {isFolder && (item as TreeFolder).totalSize && (
            <span className="text-xs text-muted-foreground flex-shrink-0">
              ({formatFileSize(Number((item as TreeFolder).totalSize!))})
            </span>
          )}
        </label>
      </div>

      {isFolder && isExpanded && hasChildren && (
        <div>
          {children.map((childNode) => (
            <TreeNodeComponent
              key={childNode.item.id}
              node={childNode}
              isExpanded={expandedFolders.has(childNode.item.id)}
              onToggleExpand={onToggleExpand}
              onToggleSelect={onToggleSelect}
              expandedFolders={expandedFolders}
              selectedSet={selectedSet}
              partlySelectedSet={partlySelectedSet}
              showFiles={showFiles}
              showFolders={showFolders}
              singleSelection={singleSelection}
              useRadioButtons={useRadioButtons}
              useCheckboxAsRadio={useCheckboxAsRadio}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function FileTree({
  files,
  folders,
  selectedItems,
  onSelectionChange,
  showFiles = true,
  showFolders = true,
  className,
  maxHeight = "400px",
  singleSelection = false,
  useRadioButtons = false,
  useCheckboxAsRadio = false,
  searchQuery = "",
  autoExpandToItem = null,
}: FileTreeProps) {
  const t = useTranslations();
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  // Every item, also what a search hides: picking a folder picks all it holds.
  const everything = useMemo(
    () => [
      ...folders.map(({ id, parentId }) => ({ id, parentId })),
      ...files.map(({ id, folderId }) => ({ id, parentId: folderId })),
    ],
    [files, folders]
  );
  const selectedSet = useMemo(() => withContents(everything, selectedItems), [everything, selectedItems]);
  const partlySelectedSet = useMemo(() => partlySelected(everything, selectedSet), [everything, selectedSet]);

  const convertToTreeItems = useCallback((): TreeItem[] => {
    let treeFolders: TreeItem[] = folders.map((folder) => ({
      id: folder.id,
      name: folder.name,
      type: "folder" as const,
      parentId: folder.parentId,
      totalSize: folder.totalSize,
    }));

    let treeFiles: TreeItem[] = files.map((file) => ({
      id: file.id,
      name: file.name,
      type: "file" as const,
      size: parseInt(file.size),
      parentId: file.folderId,
    }));

    if (searchQuery.trim()) {
      const searchLower = searchQuery.toLowerCase();

      const getMatchingItems = (allItems: TreeItem[]): TreeItem[] => {
        const matching = new Set<string>();

        allItems.forEach((item) => {
          if (item.name.toLowerCase().includes(searchLower)) {
            matching.add(item.id);
          }
        });

        const addParents = (itemId: string) => {
          const item = allItems.find((i) => i.id === itemId);
          if (item && item.parentId) {
            matching.add(item.parentId);
            addParents(item.parentId);
          }
        };

        matching.forEach((itemId) => addParents(itemId));

        return allItems.filter((item) => matching.has(item.id));
      };

      const allItems = [...treeFolders, ...treeFiles];
      const filteredItems = getMatchingItems(allItems);

      treeFolders = filteredItems.filter((item) => item.type === "folder") as TreeFolder[];
      treeFiles = filteredItems.filter((item) => item.type === "file") as TreeFile[];
    }

    return [...treeFolders, ...treeFiles];
  }, [files, folders, searchQuery]);

  useEffect(() => {
    if (autoExpandToItem) {
      const allItems = convertToTreeItems();
      const item = allItems.find((i) => i.id === autoExpandToItem);
      if (item && item.parentId) {
        const pathToRoot: string[] = [];
        let currentItem: TreeItem | undefined = item;

        while (currentItem && currentItem.parentId) {
          pathToRoot.push(currentItem.parentId);
          currentItem = allItems.find((i) => i.id === currentItem!.parentId);
        }

        if (pathToRoot.length > 0) {
          setExpandedFolders(new Set(pathToRoot));
        }
      }
    }
  }, [autoExpandToItem, convertToTreeItems]);

  const tree = useMemo(() => {
    const allItems = convertToTreeItems();
    const itemMap = new Map<string, TreeItem>();
    const childrenMap = new Map<string, TreeItem[]>();

    allItems.forEach((item) => {
      itemMap.set(item.id, item);
      childrenMap.set(item.id, []);
    });

    allItems.forEach((item) => {
      if (item.parentId) {
        const parentChildren = childrenMap.get(item.parentId);
        if (parentChildren) {
          parentChildren.push(item);
        }
      }
    });

    function buildTreeNode(item: TreeItem, level: number): TreeNode {
      const children = childrenMap.get(item.id) || [];
      return {
        item,
        children: children
          .sort((a, b) => {
            if (a.type !== b.type) {
              return a.type === "folder" ? -1 : 1;
            }
            return a.name.localeCompare(b.name);
          })
          .map((child) => buildTreeNode(child, level + 1)),
        level,
      };
    }

    const rootItems = allItems.filter((item) => !item.parentId);

    return rootItems
      .sort((a, b) => {
        if (a.type !== b.type) {
          return a.type === "folder" ? -1 : 1;
        }
        return a.name.localeCompare(b.name);
      })
      .map((item) => buildTreeNode(item, 0));
  }, [convertToTreeItems]);

  const handleToggleExpand = useCallback((folderId: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      return next;
    });
  }, []);

  const handleToggleSelect = useCallback(
    (itemId: string) => {
      const isSinglePick = singleSelection || useCheckboxAsRadio;
      onSelectionChange(isSinglePick ? [itemId] : toggleItem(everything, selectedItems, itemId));
    },
    [everything, selectedItems, onSelectionChange, singleSelection, useCheckboxAsRadio]
  );

  if (tree.length === 0) {
    return (
      <div className={cn("flex items-center justify-center py-8 text-muted-foreground", className)}>
        <p>{searchQuery.trim() ? t("searchBar.noResults", { query: searchQuery }) : t("files.empty.title")}</p>
      </div>
    );
  }

  return (
    <div className={cn("border rounded-md w-full", className)}>
      <div className="overflow-auto p-2 w-full" style={{ maxHeight }}>
        {tree.map((node) => (
          <TreeNodeComponent
            key={node.item.id}
            node={node}
            isExpanded={expandedFolders.has(node.item.id)}
            onToggleExpand={handleToggleExpand}
            onToggleSelect={handleToggleSelect}
            expandedFolders={expandedFolders}
            selectedSet={selectedSet}
            partlySelectedSet={partlySelectedSet}
            showFiles={showFiles}
            showFolders={showFolders}
            singleSelection={singleSelection}
            useRadioButtons={useRadioButtons}
            useCheckboxAsRadio={useCheckboxAsRadio}
          />
        ))}
      </div>
    </div>
  );
}
