import { useState } from 'react';
import { Button } from './Button';
import { ConfirmDialog } from './ConfirmDialog';

interface ConfirmButtonProps {
  label: string;
  title: string;
  text: string;
  danger?: boolean;
  change: {
    isPending: boolean;
    error: unknown;
    reset: () => void;
    mutate: (input: void, options: { onSuccess: () => void }) => void;
  };
  onDone?: () => void;
}

/** A button that acts only after a second, explicit yes. */
export function ConfirmButton({ label, title, text, danger, change, onDone }: ConfirmButtonProps) {
  const [open, setOpen] = useState(false);
  const close = () => {
    setOpen(false);
    change.reset();
  };
  return (
    <>
      <Button kind={danger ? 'danger' : 'primary'} label={label} onPress={() => setOpen(true)} />
      {open && (
        <ConfirmDialog
          title={title}
          text={text}
          confirm={label}
          danger={danger}
          busy={change.isPending}
          error={change.error}
          onCancel={close}
          onConfirm={() =>
            change.mutate(undefined, {
              onSuccess: () => {
                setOpen(false);
                onDone?.();
              },
            })
          }
        />
      )}
    </>
  );
}
