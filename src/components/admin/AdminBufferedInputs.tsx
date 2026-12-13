import { useCallback, useEffect, useRef, useState } from "react";

interface BufferedTextInputProps {
  value: string;
  onCommit: (next: string) => void;
  disabled?: boolean | undefined;
  className?: string | undefined;
  placeholder?: string | undefined;
  "aria-label"?: string | undefined;
}

export function BufferedTextInput({
  value,
  onCommit,
  disabled,
  className,
  placeholder,
  "aria-label": ariaLabel,
}: BufferedTextInputProps) {
  const [draft, setDraft] = useState(value);
  const focusedRef = useRef(false);
  const dirtyRef = useRef(false);
  const latestDraftRef = useRef(value);
  const lastCommittedRef = useRef(value);
  const timerRef = useRef<number | null>(null);
  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;

  useEffect(() => {
    if (!focusedRef.current && !dirtyRef.current && value !== latestDraftRef.current) {
      setDraft(value);
      latestDraftRef.current = value;
      lastCommittedRef.current = value;
    }
  }, [value]);

  const flush = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!dirtyRef.current) return;
    dirtyRef.current = false;
    const next = latestDraftRef.current;
    if (next !== lastCommittedRef.current) {
      lastCommittedRef.current = next;
      onCommitRef.current(next);
    }
  }, []);

  useEffect(() => () => flush(), [flush]);

  return (
    <input
      type="text"
      aria-label={ariaLabel}
      disabled={disabled}
      placeholder={placeholder}
      value={draft}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onBlur={() => {
        focusedRef.current = false;
        flush();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          flush();
        }
      }}
      onChange={(event) => {
        const next = event.target.value;
        setDraft(next);
        latestDraftRef.current = next;
        dirtyRef.current = true;
        if (timerRef.current !== null) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => {
          flush();
        }, 350);
      }}
      className={className}
    />
  );
}

interface BufferedNumberInputProps {
  value: number;
  onCommit: (next: number) => void;
  min?: number | undefined;
  max?: number | undefined;
  step?: number | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
  "aria-label"?: string | undefined;
}

export function BufferedNumberInput({
  value,
  onCommit,
  min,
  max,
  step = 1,
  disabled,
  className,
  "aria-label": ariaLabel,
}: BufferedNumberInputProps) {
  const [draft, setDraft] = useState(String(value));
  const focusedRef = useRef(false);
  const dirtyRef = useRef(false);
  const latestDraftRef = useRef(String(value));
  const lastCommittedRef = useRef(value);
  const timerRef = useRef<number | null>(null);
  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;

  useEffect(() => {
    if (!focusedRef.current && !dirtyRef.current && value !== lastCommittedRef.current) {
      const nextStr = String(value);
      setDraft(nextStr);
      latestDraftRef.current = nextStr;
      lastCommittedRef.current = value;
    }
  }, [value]);

  const flush = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!dirtyRef.current) return;
    dirtyRef.current = false;
    const raw = latestDraftRef.current.trim();
    if (!raw) {
      setDraft(String(lastCommittedRef.current));
      latestDraftRef.current = String(lastCommittedRef.current);
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      setDraft(String(lastCommittedRef.current));
      latestDraftRef.current = String(lastCommittedRef.current);
      return;
    }
    const clamped = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, parsed));
    setDraft(String(clamped));
    latestDraftRef.current = String(clamped);
    if (clamped !== lastCommittedRef.current) {
      lastCommittedRef.current = clamped;
      onCommitRef.current(clamped);
    }
  }, [max, min]);

  useEffect(() => () => flush(), [flush]);

  return (
    <input
      type="number"
      aria-label={ariaLabel}
      disabled={disabled}
      min={min}
      max={max}
      step={step}
      value={draft}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onBlur={() => {
        focusedRef.current = false;
        flush();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          flush();
        }
      }}
      onChange={(event) => {
        const next = event.target.value;
        setDraft(next);
        latestDraftRef.current = next;
        dirtyRef.current = true;
        if (timerRef.current !== null) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => {
          flush();
        }, 400);
      }}
      className={className}
    />
  );
}
