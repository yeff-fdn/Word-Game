import { useEffect, useRef } from 'react';

interface Props {
  title: string;
  detail: string;
  confirm: string;
  cancel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ title, detail, confirm, cancel, onConfirm, onCancel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="dialog-title"
      aria-describedby="dialog-detail"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <h2 id="dialog-title">{title}</h2>
      <p id="dialog-detail">{detail}</p>
      <button type="button" className="button navy" onClick={onConfirm}>
        {confirm}
      </button>
      <button type="button" className="button outline" autoFocus onClick={onCancel}>
        {cancel}
      </button>
    </dialog>
  );
}
