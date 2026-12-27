import { useCallback, useEffect, useRef, useState } from 'react';
import type { Attachment, TesseraItem } from '@tessera/core';
import type { DialogConfig, DialogResult } from '../components/modalTypes';

/** Todos view state: Zen editor target, palette, modals and the shared dialog (re-exported by useAppState.ts). */
export function useTodoViewState() {
  const [zenTarget, setZenTarget] = useState<{
    item: TesseraItem;
    isNew: boolean;
    openToken?: number;
  } | null>(null);
  const zenDirtyRef = useRef(false);
  const [saveSignal, setSaveSignal] = useState(0);

  const [cmdOpen, setCmdOpen] = useState(false);
  const [tonesOpen, setTonesOpen] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<Attachment | null>(
    null
  );
  const [boardWizardPreset, setBoardWizardPreset] = useState<{
    wsId?: string;
    taskId?: string | null;
    taskKey?: string | null;
    defaultTitle?: string;
  } | null>(null);
  const [boardWizardOpen, setBoardWizardOpen] = useState(false);
  const [dialogConfig, setDialogConfig] = useState<DialogConfig | null>(null);
  const dialogResolverRef = useRef<((res: DialogResult | null) => void) | null>(
    null
  );
  const askDialog = useCallback(
    (cfg: DialogConfig): Promise<DialogResult | null> => {
      if (dialogResolverRef.current) {
        dialogResolverRef.current(null);
        dialogResolverRef.current = null;
      }
      return new Promise(resolve => {
        dialogResolverRef.current = resolve;
        setDialogConfig(cfg);
      });
    },
    []
  );

  const closeDialog = useCallback((result: DialogResult | null) => {
    setDialogConfig(null);
    dialogResolverRef.current?.(result);
    dialogResolverRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      if (dialogResolverRef.current) {
        dialogResolverRef.current(null);
        dialogResolverRef.current = null;
      }
    };
  }, []);

  return {
    zenTarget,
    setZenTarget,
    zenDirtyRef,
    saveSignal,
    setSaveSignal,
    cmdOpen,
    setCmdOpen,
    tonesOpen,
    setTonesOpen,
    previewAttachment,
    setPreviewAttachment,
    boardWizardPreset,
    setBoardWizardPreset,
    boardWizardOpen,
    setBoardWizardOpen,
    dialogConfig,
    setDialogConfig,
    dialogResolverRef,
    askDialog,
    closeDialog,
  };
}
