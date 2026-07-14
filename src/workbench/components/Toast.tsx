import { CheckCircle, Info, WarningCircle, X } from '@phosphor-icons/react';

export type ToastTone = 'success' | 'warning' | 'error' | 'info';
export interface ToastMessage { id: number; text: string; tone: ToastTone; }
export type Notify = (text: string, tone?: ToastTone) => void;

export function Toast({ message, onClose }: { message: ToastMessage; onClose: () => void }) {
  const Icon = message.tone === 'success'
    ? CheckCircle
    : message.tone === 'info'
      ? Info
      : WarningCircle;

  return (
    <div className={`toast toast-${message.tone}`} role="status" aria-live="polite">
      <Icon className="toast-icon" size={18} weight="fill" />
      <p className="toast-text">{message.text}</p>
      <button type="button" className="toast-close" onClick={onClose} aria-label="关闭提示">
        <X size={14} weight="bold" />
      </button>
    </div>
  );
}
