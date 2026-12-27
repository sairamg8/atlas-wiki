import { observeResize } from '@affine/component';
import { AppSidebarService } from '@affine/core/modules/app-sidebar';
import { WorkbenchService } from '@affine/core/modules/workbench';
import { useService } from '@toeverything/infra';
import { useCallback, useEffect, useRef } from 'react';

let OBSERVED = false;

export const useResponsiveSidebar = (
  hideThreshold = 540,
  floatThreshold = 768
) => {
  const previousWidthRef = useRef<number | null>(null);

  const appSidebarService = useService(AppSidebarService);
  const workbenchService = useService(WorkbenchService);

  const handleHideSidebar = useCallback(() => {
    appSidebarService.sidebar.setOpen(false);
    workbenchService.workbench.setSidebarOpen(false);
  }, [appSidebarService, workbenchService]);

  const handleFloatSidebar = useCallback(
    (float: boolean) => {
      appSidebarService.sidebar.setSmallScreenMode(float);
    },
    [appSidebarService.sidebar]
  );

  useEffect(() => {
    if (OBSERVED) {
      console.warn(
        `"${useResponsiveSidebar.name}" already observed, do not call it multiple times`
      );
      return;
    }

    OBSERVED = true;
    const unobserve = observeResize(document.body, entry => {
      if (BUILD_CONFIG.isMobileEdition) {
        return;
      }

      const width = entry.contentRect.width;
      const previousWidth = previousWidthRef.current;

      if (!BUILD_CONFIG.isElectron) {
        const floating = width <= floatThreshold;
        if (
          previousWidth === null ||
          floating !== previousWidth <= floatThreshold
        ) {
          handleFloatSidebar(floating);
        }
      }

      if (
        width <= hideThreshold &&
        (previousWidth === null || previousWidth > hideThreshold)
      ) {
        handleHideSidebar();
      }

      previousWidthRef.current = width;
    });

    return () => {
      OBSERVED = false;
      unobserve();
    };
  }, [floatThreshold, handleFloatSidebar, handleHideSidebar, hideThreshold]);
};
