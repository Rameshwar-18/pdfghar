import { useEffect, useRef, useState } from 'react';

export function useTransfer(selection: unknown) {
  const controller = useRef<AbortController | null>(null);
  const [message, update] = useState('');
  const [retry, setRetry] = useState(false);
  useEffect(() => { setRetry(false); }, [selection]);
  useEffect(() => () => controller.current?.abort(), []);
  function begin() {
    controller.current = new AbortController();
    setRetry(false);
    update('Connecting...');
    return { signal: controller.current.signal, update };
  }
  function failed(error: unknown) {
    setRetry(true);
    if (controller.current?.signal.aborted) return '';
    if (error instanceof Error && error.name === 'TimeoutError') return 'The server took too long. Retry or split the file into smaller parts.';
    if (error instanceof TypeError && error.message.includes('fetch')) return 'Cannot reach the converter. Check your connection and retry.';
    return error instanceof Error ? error.message : 'Please try again.';
  }
  return { begin, message, retry, failed, cancel: () => controller.current?.abort() };
}
