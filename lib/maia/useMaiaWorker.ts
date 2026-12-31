import { useEffect, useRef, useCallback, useState } from "react";

export interface MaiaInferenceResult {
  topMoveIndex: number;
  topMoveUci: string;
  logitsMaia: Float32Array;
  logitsValue: number | null;
}

export interface MaiaPrototypeMatch {
  playerId: number;
  confidence: number;
}

type PendingReject = (err: Error) => void;
type PendingRequest =
  | {
      type: "infer";
      resolve: (result: MaiaInferenceResult) => void;
      reject: PendingReject;
    }
  | {
      type: "match";
      resolve: (result: MaiaPrototypeMatch | null) => void;
      reject: PendingReject;
    };

export function isMaiaWorkerStopped(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function stoppedError(): Error {
  const error = new Error("Maia inference was cancelled because its worker stopped.");
  error.name = "AbortError";
  return error;
}

export function useMaiaWorker(enabled = true) {
  const workerRef = useRef<Worker | null>(null);
  const pendingRef = useRef<Map<string, PendingRequest>>(new Map());
  const [workerGeneration, setWorkerGeneration] = useState(0);
  const enabledRef = useRef(enabled);
  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const worker = new Worker(new URL("../../public/workers/maia.worker.ts", import.meta.url));
    workerRef.current = worker;
    const pendingRequests = pendingRef.current;

    worker.onmessage = (e: MessageEvent) => {
      const { id, type, ok } = e.data;
      const pending = pendingRef.current.get(id);
      if (!pending) return;
      pendingRef.current.delete(id);
      if (ok) {
        if (pending.type !== type) {
          pending.reject(new Error("Maia worker returned a response for the wrong request."));
        } else if (pending.type === "infer") {
          pending.resolve({
            topMoveIndex: e.data.topMoveIndex,
            topMoveUci: e.data.topMoveUci,
            logitsMaia: e.data.logitsMaia,
            logitsValue: typeof e.data.logitsValue === "number" ? e.data.logitsValue : null,
          });
        } else {
          pending.resolve(e.data.match);
        }
      } else {
        pending.reject(new Error(e.data.error));
      }
    };
    worker.onerror = (event) => {
      const error = new Error(event.message || "Maia worker failed to load or run.");
      for (const request of pendingRequests.values()) request.reject(error);
      pendingRequests.clear();
      if (workerRef.current === worker) workerRef.current = null;
    };
    worker.onmessageerror = () => {
      const error = new Error("Maia worker returned a message that could not be read.");
      for (const request of pendingRequests.values()) request.reject(error);
      pendingRequests.clear();
      if (workerRef.current === worker) workerRef.current = null;
    };

    return () => {
      worker.terminate();
      if (workerRef.current === worker) workerRef.current = null;
      const pending = [...pendingRequests.values()];
      pendingRequests.clear();
      for (const request of pending) request.reject(stoppedError());
    };
  }, [enabled, workerGeneration]);

  const restart = useCallback(() => {
    setWorkerGeneration((generation) => generation + 1);
  }, []);

  /** Resolves once a worker exists (e.g. right after restart()); rejects if
   * the hook is disabled or no worker appears within the timeout. */
  const waitForWorker = useCallback((timeoutMs = 15_000): Promise<Worker> => {
    return new Promise<Worker>((resolve, reject) => {
      const deadline = Date.now() + timeoutMs;
      const poll = () => {
        const worker = workerRef.current;
        if (worker) { resolve(worker); return; }
        if (!enabledRef.current || Date.now() > deadline) {
          reject(new Error("Maia worker is not available."));
          return;
        }
        setTimeout(poll, 50);
      };
      poll();
    });
  }, []);

  const postToWorker = useCallback(
    <T,>(worker: Worker, message: Record<string, unknown>, type: "infer" | "match"): Promise<T> => {
      return new Promise<T>((resolve, reject) => {
        const id = crypto.randomUUID();
        pendingRef.current.set(id, { type, resolve, reject } as PendingRequest);
        try {
          worker.postMessage({ ...message, id });
        } catch (error) {
          pendingRef.current.delete(id);
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      });
    },
    []
  );

  const infer = useCallback(
    (
      fen: string,
      selfRating: number | null,
      oppRating: number | null,
      playerId?: number,
    ) => {
      const attempt = () => {
        const worker = workerRef.current;
        if (!worker) return waitForWorker().then((ready) =>
          postToWorker<MaiaInferenceResult>(ready, { type: "infer", fen, selfRating, oppRating, playerId }, "infer")
        );
        return postToWorker<MaiaInferenceResult>(worker, { type: "infer", fen, selfRating, oppRating, playerId }, "infer");
      };
      return attempt().catch((error) => {
        // Any inference failure gets exactly one worker rebuild + retry, so a
        // dead worker or a poisoned ONNX session ("Session mismatch") heals
        // instead of leaving Maia unavailable until remount. AbortError means
        // the caller went away (unmount/restart), so it is not retried.
        if (isMaiaWorkerStopped(error)) return Promise.reject(error);
        restart();
        return waitForWorker().then(() => postToWorker<MaiaInferenceResult>(
          workerRef.current as Worker,
          { type: "infer", fen, selfRating, oppRating, playerId },
          "infer",
        ));
      });
    },
    [postToWorker, restart, waitForWorker]
  );

  const matchPrototype = useCallback((
    gameMoveUcis: string[][],
    playerName?: string | null,
  ) => {
    const attempt = () => {
      const worker = workerRef.current;
      const message = { type: "match", gameMoveUcis, playerName };
      return worker
        ? postToWorker<MaiaPrototypeMatch | null>(worker, message, "match")
        : waitForWorker().then((ready) => postToWorker<MaiaPrototypeMatch | null>(ready, message, "match"));
    };
    return attempt().catch((error) => {
      if (isMaiaWorkerStopped(error)) return Promise.reject(error);
      restart();
      return waitForWorker().then(() => postToWorker<MaiaPrototypeMatch | null>(
        workerRef.current as Worker,
        { type: "match", gameMoveUcis, playerName },
        "match",
      ));
    });
  }, [postToWorker, restart, waitForWorker]);

  return { infer, matchPrototype, restart };
}


 
