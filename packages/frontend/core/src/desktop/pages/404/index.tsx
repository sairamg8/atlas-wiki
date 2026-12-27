import { NotFoundPage } from '@affine/component/not-found-page';
import { DesktopApiService } from '@affine/core/modules/desktop-api';
import { useServiceOptional } from '@toeverything/infra';
import type { ReactElement } from 'react';
import { useCallback, useEffect } from 'react';

import {
  RouteLogic,
  useNavigateHelper,
} from '../../../components/hooks/use-navigate-helper';

const noop = () => {};

/**
 * only for web, should not be used in electron
 *
 * Atlas fork: no accounts, so no signed-in user, sign-out or sign-in form here.
 * That form was all that AFFiNE shows for `noPermission`, so it changes nothing.
 */
export const PageNotFound = ({
  hint,
}: {
  hint?: string;
  noPermission?: boolean;
}): ReactElement => {
  const desktopApi = useServiceOptional(DesktopApiService);
  const { jumpToIndex } = useNavigateHelper();

  const handleBackButtonClick = useCallback(
    () => jumpToIndex(RouteLogic.REPLACE),
    [jumpToIndex]
  );

  useEffect(() => {
    desktopApi?.handler.ui.pingAppLayoutReady().catch(console.error);
  }, [desktopApi]);

  return (
    <NotFoundPage
      hint={hint}
      user={null}
      onBack={handleBackButtonClick}
      onSignOut={noop}
    />
  );
};

export const Component = () => {
  return <PageNotFound />;
};
