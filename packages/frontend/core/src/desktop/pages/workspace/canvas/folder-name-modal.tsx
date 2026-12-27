import { PromptModal } from '@affine/component';

/**
 * Asks for a folder name. Render it only while asking: `usePromptModal` keeps
 * one dialog for the whole app, so it ignores `defaultValue` and still shows
 * the text of a cancelled question.
 */
export const FolderNameModal = ({
  title,
  confirmText,
  currentName = '',
  onSubmit,
  onClose,
}: {
  title: string;
  confirmText: string;
  currentName?: string;
  /** Gets the trimmed name; not called when it is empty or unchanged. */
  onSubmit: (name: string) => void;
  onClose: () => void;
}) => {
  const submit = (text: string) => {
    const name = text.trim();
    if (!name) return;
    onClose();
    if (name !== currentName) onSubmit(name);
  };

  return (
    <PromptModal
      open
      onOpenChange={onClose}
      title={title}
      label="Name"
      defaultValue={currentName}
      inputOptions={{
        'aria-label': 'Folder name',
        placeholder: 'Folder name',
        autoSelect: true,
        onEnter: submit,
        onKeyDown: e => {
          // Or the same key press also clicks the button that opened this
          // dialog, once it has the focus back.
          if (e.key === 'Enter') e.preventDefault();
        },
      }}
      confirmText={confirmText}
      confirmButtonOptions={{ variant: 'primary' }}
      autoFocusConfirm={false}
      onConfirm={submit}
    />
  );
};
