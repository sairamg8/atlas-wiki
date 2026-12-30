import { lazy, Suspense, type Dispatch, type SetStateAction } from "react";
import type { AppPreferences, TesseraItem, TesseraSnapshot } from "@tessera/core";
import type { DialogConfig, DialogResult } from "./modalTypes";

const WhiteboardView = lazy(() => import("./WhiteboardView").then((m) => ({ default: m.WhiteboardView })));
const ConstellationView = lazy(() => import("./ConstellationView").then((m) => ({ default: m.ConstellationView })));
const RiverView = lazy(() => import("./RiverView").then((m) => ({ default: m.RiverView })));

interface AppAuxPanelsProps {
  prefs: AppPreferences;
  snapshot: TesseraSnapshot;
  filteredItems: TesseraItem[];
  workspaceSessions: TesseraSnapshot["sessions"];
  setPrefs: Dispatch<SetStateAction<AppPreferences>>;
  setSnapshot: Dispatch<SetStateAction<TesseraSnapshot>>;
  setBoardWizardPreset: Dispatch<SetStateAction<{ wsId?: string; taskId?: string | null; taskKey?: string | null; defaultTitle?: string } | null>>;
  setBoardWizardOpen: Dispatch<SetStateAction<boolean>>;
  askDialog: (config: DialogConfig) => Promise<DialogResult | null>;
  showToast: (message: string) => void;
  openItemInZen: (id: string) => Promise<void>;
  applyItemUpdateWithWip: (id: string, patch: Partial<TesseraItem>) => void;
}

export function AppAuxPanels({
  prefs, snapshot, filteredItems, workspaceSessions, setPrefs, setSnapshot,
  setBoardWizardPreset, setBoardWizardOpen, askDialog, showToast, openItemInZen,
  applyItemUpdateWithWip
}: AppAuxPanelsProps) {
  return (
    <>
        {prefs.view === "whiteboard" && (
          <Suspense fallback={<div style={{ padding: 24, fontSize: "var(--fs-secondary)", color: "var(--text-muted)" }}>Loading Whiteboard…</div>}>
            <WhiteboardView
              boards={snapshot.whiteboards}
              workspaces={snapshot.workspaces}
              items={snapshot.items}
              activeWorkspaceId={prefs.activeWorkspaceId}
              activeBoardId={prefs.activeWhiteboardId ?? null}
              sidebarCollapsed={Boolean(prefs.wbSidebarCollapsed)}
              collapsedFolders={prefs.wbCollapsedFolders ?? {}}
              theme={prefs.theme}
              onSelectBoard={(boardId) => setPrefs((p) => ({ ...p, activeWhiteboardId: boardId }))}
              onToggleSidebar={() => setPrefs((p) => ({ ...p, wbSidebarCollapsed: !p.wbSidebarCollapsed }))}
              onToggleFolder={(wsId) =>
                setPrefs((p) => ({
                  ...p,
                  wbCollapsedFolders: {
                    ...(p.wbCollapsedFolders ?? {}),
                    [wsId]: !(p.wbCollapsedFolders ?? {})[wsId]
                  }
                }))
              }
              onSaveBoardScene={(boardId, sceneJson) => {
                const now = Date.now();
                setSnapshot((prev) => ({
                  ...prev,
                  updatedAt: now,
                  whiteboards: prev.whiteboards.map((b) =>
                    b.id === boardId ? { ...b, sceneJson, updatedAt: now } : b
                  )
                }));
              }}
              onOpenNewBoardModal={(preset) => {
                setBoardWizardPreset(preset ?? null);
                setBoardWizardOpen(true);
              }}
              onRenameBoard={async (boardId) => {
                const res = await askDialog({
                  title: "Rename Whiteboard",
                  hasInput: true,
                  defaultValue: snapshot.whiteboards.find((b) => b.id === boardId)?.name,
                  confirmText: "Rename"
                });
                const name = res?.value.trim();
                if (!name) return;
                const now = Date.now();
                setSnapshot((prev) => ({
                  ...prev,
                  updatedAt: now,
                  whiteboards: prev.whiteboards.map((b) => (b.id === boardId ? { ...b, name, updatedAt: now } : b))
                }));
              }}
              onDeleteBoard={async (boardId) => {
                const name = snapshot.whiteboards.find((b) => b.id === boardId)?.name;
                const res = await askDialog({
                  title: "Delete Whiteboard?",
                  message: `Delete "${name}" and its drawing on all your devices? This cannot be undone.`,
                  confirmText: "Delete",
                  danger: true
                });
                if (!res) return;
                const now = Date.now();
                const nextAlive = snapshot.whiteboards.find((b) => !b.deletedAt && b.id !== boardId)?.id ?? null;
                setSnapshot((prev) => ({
                  ...prev,
                  updatedAt: now,
                  whiteboards: prev.whiteboards.map((b) => (b.id === boardId ? { ...b, deletedAt: now, updatedAt: now } : b))
                }));
                if (prefs.activeWhiteboardId === boardId) {
                  setPrefs((p) => ({ ...p, activeWhiteboardId: nextAlive }));
                }
                showToast("Board removed");
              }}
            />
          </Suspense>
        )}

        {prefs.view === "constellation" && (
          <Suspense fallback={<div style={{ padding: 24, fontSize: "var(--fs-secondary)", color: "var(--text-muted)" }}>Loading Constellation…</div>}>
            <ConstellationView
              items={filteredItems}
              tethers={snapshot.tethers}
              theme={prefs.theme}
              onSelectItem={openItemInZen}
            />
          </Suspense>
        )}

        {prefs.view === "river" && (
          <Suspense fallback={<div style={{ padding: 24, fontSize: "var(--fs-secondary)", color: "var(--text-muted)" }}>Loading Vitality River…</div>}>
            <RiverView
              items={filteredItems}
              allItems={snapshot.items}
              sessions={workspaceSessions}
              workspaces={snapshot.workspaces}
              selectedDateIso={prefs.selectedDateIso ?? null}
              onSelectDate={(iso) => setPrefs((p) => ({ ...p, selectedDateIso: iso }))}
              onSelectItem={(id) => void openItemInZen(id)}
              onUpdateItem={applyItemUpdateWithWip}
            />
          </Suspense>
        )}
    </>
  );
}
