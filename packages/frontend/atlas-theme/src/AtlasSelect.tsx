import { useEffect, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

import {
  findSelectPortalHost,
  SelectCheckIcon,
  SelectChevronIcon,
  useAtlasSelectFloating,
  useAtlasSelectHighlight,
} from './atlasSelectParts';

export interface AtlasSelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface AtlasSelectProps<T extends string = string> {
  value: T;
  options: ReadonlyArray<AtlasSelectOption<T>>;
  onChange: (value: T) => void;
  ariaLabel?: string;
  title?: string;
  className?: string;
  menuClassName?: string;
  placeholder?: string;
  disabled?: boolean;
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
  fullWidth?: boolean;
  dataStatus?: string;
  dataS?: string;
}

/**
 * Shared accessible custom Select dropdown styled cleanly for Light & Obsidian Inter themes.
 */
export function AtlasSelect<T extends string = string>({
  value,
  options,
  onChange,
  ariaLabel,
  title,
  className = '',
  menuClassName = '',
  placeholder = 'Select…',
  disabled = false,
  size = 'sm',
  align = 'left',
  fullWidth = false,
  dataStatus,
  dataS,
}: AtlasSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const { refs, floatingStyles, isPositioned } = useAtlasSelectFloating(
    open,
    align
  );
  const { reference: triggerRef, floating: menuRef } = refs;
  const listId = useId();

  const selectedOption = useMemo(
    () => options.find(opt => opt.value === value) ?? null,
    [options, value]
  );

  const activeOptionId =
    open && activeIndex >= 0 && options[activeIndex]
      ? `${listId}-opt-${activeIndex}`
      : undefined;

  const moveFocus = useAtlasSelectHighlight({
    open,
    value,
    options,
    activeIndex,
    setActiveIndex,
    activeOptionId,
    menuRef,
  });

  // Guarantee only one AtlasSelect menu stays open across pointer, keyboard,
  // focus, and programmatic click() triggers.
  useEffect(() => {
    if (!open) return;
    window.dispatchEvent(
      new CustomEvent('atlas-select:open', { detail: listId })
    );
    const onOtherOpen = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== listId) {
        setOpen(false);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      )
        return;
      setOpen(false);
    };
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as Node | null;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      )
        return;
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === 'Tab') {
        setOpen(false);
      }
    };
    window.addEventListener('atlas-select:open', onOtherOpen);
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('focusin', onFocusIn, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('atlas-select:open', onOtherOpen);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('focusin', onFocusIn, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, listId, triggerRef, menuRef]);

  const commitIndex = (idx: number) => {
    const opt = options[idx];
    if (!opt || opt.disabled) return;
    if (opt.value !== value) {
      onChange(opt.value);
    }
    setOpen(false);
    triggerRef.current?.focus();
  };

  const portalHost = findSelectPortalHost(triggerRef.current);

  const menuEl =
    open && portalHost
      ? createPortal(
          <div
            ref={refs.setFloating}
            id={listId}
            role="listbox"
            aria-label={ariaLabel}
            className={`atlas-select-menu ${menuClassName}`.trim()}
            style={{
              ...floatingStyles,
              width: 'max-content',
              visibility: isPositioned ? 'visible' : 'hidden',
            }}
          >
            {options.length === 0 ? (
              <div
                className="atlas-select-empty"
                role="option"
                aria-disabled="true"
                aria-selected="false"
              >
                No options
              </div>
            ) : (
              options.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === activeIndex;
                return (
                  <button
                    key={opt.value}
                    id={`${listId}-opt-${idx}`}
                    tabIndex={-1}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={opt.disabled}
                    className={`atlas-select-option${isSelected ? ' is-selected' : ''}${
                      isHighlighted ? ' is-highlighted' : ''
                    }`}
                    onMouseEnter={() => {
                      if (!opt.disabled) setActiveIndex(idx);
                    }}
                    onClick={() => commitIndex(idx)}
                  >
                    <span className="atlas-select-option-main">
                      <span className="atlas-select-option-label">
                        {opt.label}
                      </span>
                      {opt.description && (
                        <span className="atlas-select-option-desc">
                          {opt.description}
                        </span>
                      )}
                    </span>
                    {isSelected && <SelectCheckIcon />}
                  </button>
                );
              })
            )}
          </div>,
          portalHost
        )
      : null;

  return (
    <>
      <button
        ref={refs.setReference}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={activeOptionId}
        aria-label={ariaLabel}
        title={title}
        disabled={disabled}
        data-s={dataS}
        data-status={dataStatus}
        className={`atlas-select-trigger is-${size}${fullWidth ? ' is-full' : ''}${
          open ? ' is-open' : ''
        }${className ? ` ${className}` : ''}`}
        onClick={() => {
          if (!disabled) setOpen(v => !v);
        }}
        onKeyDown={e => {
          if (disabled) return;
          if (
            !open &&
            (e.key === 'ArrowDown' ||
              e.key === 'ArrowUp' ||
              e.key === ' ' ||
              e.key === 'Enter')
          ) {
            e.preventDefault();
            setOpen(true);
            return;
          }
          if (open) {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              moveFocus(1);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              moveFocus(-1);
            } else if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              if (activeIndex >= 0) commitIndex(activeIndex);
            }
          }
        }}
      >
        <span className="atlas-select-value">
          {selectedOption?.label ?? placeholder}
        </span>
        <SelectChevronIcon />
      </button>
      {menuEl}
    </>
  );
}
