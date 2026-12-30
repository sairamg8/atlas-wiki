import clsx from 'clsx';
import type { FC } from 'react';

import { AtlasLogo } from '../../ui/atlas-logo';
import { authHeaderWrapper } from './share.css';

export const AuthHeader: FC<{
  title: string;
  subTitle?: string;
  className?: string;
}> = ({ title, subTitle, className }) => {
  return (
    <div className={clsx(authHeaderWrapper, className)}>
      <p>
        <AtlasLogo size={20} className="logo" />
        {title}
      </p>
      <p>{subTitle}</p>
    </div>
  );
};
