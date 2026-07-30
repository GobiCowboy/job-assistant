import { SpinnerGap, X } from '@phosphor-icons/react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react';

export interface AiOperationProgress {
  total: number;
  done: number;
  failed?: number;
  currentLabel: string;
}

export type AiOperationKind = 'analysis' | 'profile' | 'resume' | 'connection';

export interface AiOperationOverlayState {
  kind: AiOperationKind;
  title: string;
  progress: AiOperationProgress;
  onCancel?: () => void;
  cancelLabel?: string;
}

interface UseAiOperationOverlayOptions extends AiOperationOverlayState {
  active: boolean;
}

interface OverlayController {
  show: (overlay: AiOperationOverlayState) => void;
  hide: () => void;
}

const COPY: Record<AiOperationKind, { kicker: string; lockMessage: string }> = {
  analysis: {
    kicker: 'AI 职位分析',
    lockMessage: '分析完成前工作台会保持锁定'
  },
  profile: {
    kicker: 'AI 画像润色',
    lockMessage: '润色完成前工作台会保持锁定'
  },
  resume: {
    kicker: 'AI 简历生成',
    lockMessage: '生成完成前工作台会保持锁定'
  },
  connection: {
    kicker: 'AI 连接测试',
    lockMessage: '测试完成前工作台会保持锁定'
  }
};

const AiOperationOverlayContext = createContext<OverlayController | null>(null);

export function AiOperationOverlayProvider({ children }: { children: ReactNode }) {
  const [overlay, setOverlay] = useState<AiOperationOverlayState | null>(null);
  const show = useCallback((next: AiOperationOverlayState) => setOverlay(next), []);
  const hide = useCallback(() => setOverlay(null), []);
  const controller = useMemo(() => ({ show, hide }), [hide, show]);

  return (
    <AiOperationOverlayContext.Provider value={controller}>
      {children}
      {overlay && <AiOperationOverlay overlay={overlay} />}
    </AiOperationOverlayContext.Provider>
  );
}

/**
 * 页面只上报当前 AI 操作状态；遮罩结构、文案和可访问性行为统一由 Provider 渲染。
 */
export function useAiOperationOverlay({
  active,
  kind,
  title,
  progress,
  onCancel,
  cancelLabel
}: UseAiOperationOverlayOptions) {
  const controller = useContext(AiOperationOverlayContext);
  if (!controller) {
    throw new Error('useAiOperationOverlay must be used inside AiOperationOverlayProvider.');
  }

  useEffect(() => {
    if (!active) {
      controller.hide();
      return;
    }
    controller.show({
      kind,
      title,
      onCancel,
      cancelLabel,
      progress: {
        total: progress.total,
        done: progress.done,
        failed: progress.failed,
        currentLabel: progress.currentLabel
      }
    });
  }, [
    active,
    cancelLabel,
    controller,
    kind,
    onCancel,
    progress.currentLabel,
    progress.done,
    progress.failed,
    progress.total,
    title
  ]);

  useEffect(() => () => controller.hide(), [controller]);
}

export function AiOperationOverlay({ overlay }: { overlay: AiOperationOverlayState }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const { title, progress } = overlay;
  const { kicker, lockMessage } = COPY[overlay.kind];
  const percent = Math.round((progress.done / Math.max(1, progress.total)) * 100);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    (cancelButtonRef.current ?? dialogRef.current)?.focus();
    const timer = window.setInterval(() => setElapsedSeconds((seconds) => seconds + 1), 1_000);
    const lockKeyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && overlay.onCancel) {
        event.preventDefault();
        event.stopPropagation();
        overlay.onCancel();
        return;
      }
      if (event.key === 'Tab' && overlay.onCancel) {
        event.preventDefault();
        cancelButtonRef.current?.focus();
        return;
      }
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('keydown', lockKeyboard, true);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('keydown', lockKeyboard, true);
      previousFocus?.focus();
    };
  }, [overlay.onCancel]);

  return (
    <div className="ai-operation-overlay" aria-hidden="false">
      <div
        ref={dialogRef}
        className="ai-operation-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-operation-title"
        aria-describedby="ai-operation-description"
        tabIndex={-1}
      >
        <div className="ai-operation-spinner" aria-hidden="true">
          <SpinnerGap size={34} weight="bold" />
        </div>
        <p className="ai-operation-kicker">{kicker}</p>
        <h2 id="ai-operation-title">{title}</h2>
        <p id="ai-operation-description" className="ai-operation-current">
          {progress.currentLabel || '正在准备所需资料…'}
        </p>
        <div className="ai-operation-progress" aria-label={`已完成 ${progress.done} / ${progress.total}`}>
          <div className="ai-operation-progress-meta">
            <span>
              已完成 {progress.done} / {progress.total}
              {(progress.failed ?? 0) > 0 ? ` · 失败 ${progress.failed}` : ''}
            </span>
            <strong>{progress.total === 1 ? '处理中' : `${percent}%`}</strong>
          </div>
          <div className="ai-operation-track" aria-hidden="true">
            <span style={{ width: `${percent}%` }} />
            {progress.done < progress.total && <i />}
          </div>
        </div>
        <p className="ai-operation-wait">
          当前请求已等待 {elapsedSeconds} 秒 · {lockMessage}
        </p>
        {overlay.onCancel && (
          <button
            ref={cancelButtonRef}
            type="button"
            className="button ai-operation-cancel"
            onClick={overlay.onCancel}
          >
            <X size={15} />
            {overlay.cancelLabel ?? '停止等待并退出'}
          </button>
        )}
      </div>
    </div>
  );
}
