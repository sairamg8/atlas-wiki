import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { reportError } from '@atlas/shared';

/** Longest time Save is held back for a file. */
export const FILE_WAIT_MS = 20_000;

/**
 * The files being attached right now. Saving waits for them (afterFiles), so
 * none is lost, but a file that never finishes cannot block the editor.
 */
export function useZenFileJobs(
  setAttachmentError: Dispatch<SetStateAction<string | null>>
) {
  const jobsRef = useRef(new Set<symbol>());
  const lostFileRef = useRef(false);
  const waitedTooLongRef = useRef(false);
  const waiterRef = useRef<((ready: boolean) => void) | null>(null);
  const [pendingFiles, setPendingFiles] = useState(0);
  const [waitingForFiles, setWaitingForFiles] = useState(false);

  const settle = (ready: boolean) => {
    const waiter = waiterRef.current;
    if (!waiter) return;
    waiterRef.current = null;
    setWaitingForFiles(false);
    waiter(ready);
  };

  const startJob = () => {
    if (jobsRef.current.size === 0) lostFileRef.current = false;
    waitedTooLongRef.current = false;
    const job = Symbol('file');
    jobsRef.current.add(job);
    setPendingFiles(jobsRef.current.size);
    setAttachmentError(null);
    return job;
  };

  /** False once the draft of this job was closed or saved without it. */
  const isLive = (job: symbol) => jobsRef.current.has(job);

  /** Call it together with the draft update, so both arrive in one render. */
  const endJob = (job: symbol, error: string | null, lostFile = false) => {
    if (!jobsRef.current.delete(job)) return;
    setPendingFiles(jobsRef.current.size);
    if (!error) return;
    if (lostFile) lostFileRef.current = true;
    setAttachmentError(error);
  };

  const dropJobs = () => {
    jobsRef.current.clear();
    setPendingFiles(0);
    settle(false);
  };

  // An effect, because the finished files are in the draft only after a render.
  useEffect(() => {
    if (pendingFiles === 0) settle(!lostFileRef.current);
  }, [pendingFiles]);
  useEffect(() => () => waiterRef.current?.(false), []);

  /**
   * Runs `action` once the files are in the draft; it must read the draft from
   * a ref. Does not run it when a file failed or takes too long: the user sees
   * why, and the next try goes on without that file.
   */
  const afterFiles = <T>(action: () => T): T | Promise<Awaited<T> | null> => {
    if (pendingFiles === 0) return action();
    if (waitedTooLongRef.current) {
      dropJobs();
      return action();
    }
    if (waiterRef.current) return Promise.resolve(null);
    setWaitingForFiles(true);
    return new Promise<boolean>(resolve => {
      const timer = setTimeout(() => {
        waitedTooLongRef.current = true;
        const message =
          'A file is still being read. Wait for it, or save again to save without it.';
        setAttachmentError(message);
        reportError(message, 'Not saved yet');
        settle(false);
      }, FILE_WAIT_MS);
      waiterRef.current = ready => {
        clearTimeout(timer);
        resolve(ready);
      };
    }).then(ready => (ready ? action() : null)) as Promise<Awaited<T> | null>;
  };

  return {
    mediaBusy: pendingFiles > 0,
    waitingForFiles,
    startJob,
    isLive,
    endJob,
    dropJobs,
    afterFiles,
  };
}
