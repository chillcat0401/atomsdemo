import type { AgentStreamEvent, RaceStreamEvent } from "@/types/atoms";

export function createAgentSseResponse<Event extends AgentStreamEvent | RaceStreamEvent>(
  requestSignal: AbortSignal,
  generate: (send: (event: Event) => void, signal: AbortSignal, deadline: AbortSignal) => Promise<void>,
) {
  const disconnect = new AbortController();
  const transport = AbortSignal.any([requestSignal, disconnect.signal]);
  // Reserve time to persist the final status before the platform stops the request.
  const deadline = AbortSignal.timeout(55_000);
  const signal = AbortSignal.any([transport, deadline]);
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const sendFrame = (frame: string) => {
        if (transport.aborted) return;
        try {
          controller.enqueue(encoder.encode(frame));
        } catch {
          disconnect.abort();
        }
      };
      const heartbeat = setInterval(() => sendFrame(": keep-alive\n\n"), 4_000);
      const stopHeartbeat = () => clearInterval(heartbeat);
      signal.addEventListener("abort", stopHeartbeat, { once: true });

      if (signal.aborted) stopHeartbeat();
      sendFrame(": connected\n\n");
      const finish = (error?: unknown) => {
        stopHeartbeat();
        signal.removeEventListener("abort", stopHeartbeat);
        if (disconnect.signal.aborted) return;
        if (error) controller.error(error);
        else controller.close();
      };
      void generate((event) => sendFrame(`data: ${JSON.stringify(event)}\n\n`), signal, deadline)
        .then(() => finish(), finish);
    },
    cancel() {
      disconnect.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
