import * as Dialog from "@radix-ui/react-dialog";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm: () => void;
}

export function ConfirmDialog({ open, onOpenChange, title, body, confirmLabel, onConfirm }: Props) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#020812]/70 backdrop-blur-sm tide-fade" />
        <Dialog.Content
          onClick={(e) => e.stopPropagation()}
          className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-[#1E3A57] bg-[#0B1724] p-6 tide-pop"
        >
          <Dialog.Title className="font-display text-xl font-semibold">{title}</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm text-[#8BA2B9]">{body}</Dialog.Description>
          <div className="mt-6 flex flex-col gap-2">
            <button data-testid="confirm-dialog-confirm-btn" onClick={onConfirm} className="tide-btn rounded-full bg-red-500 py-2.5 font-semibold text-white hover:bg-red-600">
              {confirmLabel}
            </button>
            <Dialog.Close data-testid="confirm-dialog-cancel-btn" className="rounded-full border border-[#1E3A57] py-2.5 font-semibold text-[#F0F9FF] hover:bg-[#102235]">
              Keep it
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
