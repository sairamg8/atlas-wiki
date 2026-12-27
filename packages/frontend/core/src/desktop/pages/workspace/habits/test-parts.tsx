import type { ReactNode } from 'react';

/** Plain stand-ins for the parts of @affine/component that Habits uses, for tests. */
type Props = Record<string, unknown> & { children?: ReactNode };

export const Button = ({
  prefix: _,
  variant: _v,
  size: _s,
  ...rest
}: Props) => <button type="button" {...rest} />;
export const IconButton = ({ icon: _, size: _s, ...rest }: Props) => (
  <button type="button" {...rest} />
);
export const Loading = () => null;
export const Menu = ({ items, children }: Props) => (
  <>
    {children}
    <div role="menu">{items as ReactNode}</div>
  </>
);
export const MenuItem = ({ onSelect, checked, children }: Props) => (
  <div
    role="menuitemcheckbox"
    aria-checked={checked as boolean}
    onClick={onSelect as () => void}
  >
    {children}
  </div>
);
export const Modal = ({ title, persistent, children }: Props) => (
  <div
    role="dialog"
    aria-label={title as string}
    data-persistent={persistent as boolean}
  >
    {children}
  </div>
);
export const useConfirmModal = () => ({ openConfirmModal: () => {} });
export const observeResize = () => () => {};
