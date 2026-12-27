import { Loading, Scrollable } from '@affine/component';
import { WorkspaceDetailSkeleton } from '@affine/component/setting-components';
import type { ModalProps } from '@affine/component/ui/modal';
import { Modal } from '@affine/component/ui/modal';
import {
  DefaultServerService,
  ServersService,
} from '@affine/core/modules/cloud';
import type { DialogComponentProps } from '@affine/core/modules/dialogs';
import type {
  SettingTab,
  WORKSPACE_DIALOG_SCHEMA,
} from '@affine/core/modules/dialogs/constant';
import { GlobalContextService } from '@affine/core/modules/global-context';
import { createIsland, type Island } from '@affine/core/utils/island';
import { useTranslation } from '@affine/i18n';
import { FrameworkScope, useLiveData, useService } from '@toeverything/infra';
import {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { flushSync } from 'react-dom';

import { GeneralSetting, useGeneralSettingList } from './general-setting';
import { PhoneBackBar, useIsPhone } from './phone-nav';
import * as phoneStyle from './phone-nav.css';
import { SettingSidebar } from './setting-sidebar';
import * as style from './style.css';
import {
  SubPageContext,
  type SubPageContextType,
  SubPageTarget,
} from './sub-page';
import type { SettingState } from './types';
import { useWorkspaceSettingList, WorkspaceSetting } from './workspace-setting';

interface SettingProps extends ModalProps {
  activeTab?: SettingTab;
  onCloseSetting: () => void;
  scrollAnchor?: string;
  isPhone: boolean;
  phonePage: boolean;
  setPhonePage: (open: boolean) => void;
}

const isWorkspaceSetting = (key: string): boolean =>
  key.startsWith('workspace:');

const CenteredLoading = () => {
  return (
    <div className={style.centeredLoading}>
      <Loading size={24} />
    </div>
  );
};

const SettingModalInner = ({
  activeTab: requestedTab,
  onCloseSetting,
  scrollAnchor: initialScrollAnchor,
  isPhone,
  phonePage,
  setPhonePage,
}: SettingProps) => {
  const initialActiveTab = requestedTab ?? 'appearance';
  const showContent = !isPhone || phonePage;
  const generalList = useGeneralSettingList();
  const workspaceList = useWorkspaceSettingList();
  const [subPageIslands, setSubPageIslands] = useState<Island[]>([]);
  const [settingState, setSettingState] = useState<SettingState>({
    activeTab: initialActiveTab,
    scrollAnchor: initialScrollAnchor,
  });
  const globalContextService = useService(GlobalContextService);
  const { i18n } = useTranslation('translation');

  const currentServerId = useLiveData(
    globalContextService.globalContext.serverId.$
  );
  const currentLanguageKey = i18n.resolvedLanguage ?? i18n.language;
  const serversService = useService(ServersService);
  const defaultServerService = useService(DefaultServerService);
  const currentServer =
    useLiveData(
      currentServerId ? serversService.server$(currentServerId) : null
    ) ?? defaultServerService.server;

  const modalContentRef = useRef<HTMLDivElement>(null);
  const modalContentWrapperRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const wrapper = modalContentWrapperRef.current;
    const content = modalContentRef.current;
    if (!showContent || !wrapper || !content) return;
    const measure = () => {
      const width = wrapper.offsetWidth;
      const height = wrapper.offsetHeight;
      const contentWidth = content.offsetWidth;
      wrapper.style.setProperty('--setting-modal-width', `${width}px`);
      wrapper.style.setProperty('--setting-modal-height', `${height}px`);
      wrapper.style.setProperty(
        '--setting-modal-content-width',
        `${contentWidth}px`
      );
      wrapper.style.setProperty(
        '--setting-modal-gap-x',
        `${(width - contentWidth) / 2}px`
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, [showContent, currentServerId, currentLanguageKey]);

  const onTabChange = useCallback(
    (key: SettingTab) => {
      setSettingState({ activeTab: key });
      setPhonePage(true);
    },
    [setPhonePage]
  );

  const addSubPageIsland = useCallback(() => {
    const island = createIsland();
    setSubPageIslands(prev => [...prev, island]);
    const dispose = () => {
      setSubPageIslands(prev => prev.filter(i => i !== island));
    };
    return { island, dispose };
  }, []);

  const contextValue = useMemo(
    () =>
      ({
        islands: subPageIslands,
        addIsland: addSubPageIsland,
      }) satisfies SubPageContextType,
    [subPageIslands, addSubPageIsland]
  );

  useEffect(() => {
    if (settingState.scrollAnchor) {
      flushSync(() => {
        const target = modalContentRef.current?.querySelector(
          `#${settingState.scrollAnchor}`
        );
        if (target) {
          target.scrollIntoView();
        }
      });
    }
    modalContentWrapperRef.current?.scrollTo({ top: 0 });
  }, [settingState]);
  return (
    <FrameworkScope
      key={`setting-modal-${currentServerId}-${currentLanguageKey}`}
      scope={currentServer.scope}
    >
      {isPhone && phonePage ? null : (
        <SettingSidebar
          activeTab={settingState.activeTab}
          onTabChange={onTabChange}
          phoneList={isPhone}
        />
      )}
      {!showContent ? null : (
        <div className={isPhone ? phoneStyle.page : phoneStyle.contents}>
          {isPhone ? (
            <PhoneBackBar
              title={
                [...generalList, ...workspaceList].find(
                  i => i.key === settingState.activeTab
                )?.title ?? ''
              }
              onBack={() => setPhonePage(false)}
            />
          ) : null}
          <SubPageContext.Provider value={contextValue}>
            <Scrollable.Root>
              <Scrollable.Viewport
                data-testid="setting-modal-content"
                className={style.wrapper}
                ref={modalContentWrapperRef}
                data-setting-page
                data-open
              >
                <div className={style.centerContainer}>
                  <div ref={modalContentRef} className={style.content}>
                    <Suspense fallback={<WorkspaceDetailSkeleton />}>
                      {isWorkspaceSetting(settingState.activeTab) ? (
                        <WorkspaceSetting
                          activeTab={settingState.activeTab}
                          scrollAnchor={settingState.scrollAnchor}
                          onCloseSetting={onCloseSetting}
                          onChangeSettingState={setSettingState}
                        />
                      ) : !isWorkspaceSetting(settingState.activeTab) ? (
                        <GeneralSetting
                          activeTab={settingState.activeTab}
                          onChangeSettingState={setSettingState}
                        />
                      ) : null}
                    </Suspense>
                  </div>
                </div>
                <Scrollable.Scrollbar />
              </Scrollable.Viewport>
              <SubPageTarget />
            </Scrollable.Root>
          </SubPageContext.Provider>
        </div>
      )}
    </FrameworkScope>
  );
};

export const SettingDialog = ({
  close,
  activeTab,
  scrollAnchor,
}: DialogComponentProps<WORKSPACE_DIALOG_SCHEMA['setting']>) => {
  const isPhone = useIsPhone();
  // General entry points show the list. Shortcuts to a specific page
  // (for instance Storage from Todos) still go straight to that page.
  const [phonePage, setPhonePage] = useState(activeTab !== undefined);
  return (
    <Modal
      width={1280}
      height={920}
      contentOptions={{
        ['data-testid' as string]: 'setting-modal',
        ['data-phone' as string]: isPhone ? '' : undefined,
        onEscapeKeyDown: event => {
          // Android Back dispatches Escape to the topmost dialog.
          if (isPhone && phonePage) {
            event.preventDefault();
            setPhonePage(false);
          }
        },
        className: style.settingModal,
        style: {
          padding: 0,
          overflow: 'hidden',
          display: 'flex',
        },
      }}
      open
      onOpenChange={() => close()}
      closeButtonOptions={{
        className: style.settingClose,
        style: { insetInlineEnd: 14, top: 14 },
      }}
    >
      <Suspense fallback={<CenteredLoading />}>
        <SettingModalInner
          activeTab={activeTab}
          isPhone={isPhone}
          phonePage={phonePage}
          setPhonePage={setPhonePage}
          onCloseSetting={close}
          scrollAnchor={scrollAnchor}
        />
      </Suspense>
    </Modal>
  );
};
