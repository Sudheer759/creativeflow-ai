import type { AgentErrorPayload, AgentSnapshot } from "@/types/agent";

export interface StreamHandlers {
  onSnapshot: (snapshot: AgentSnapshot) => void;
  onDone: (snapshot: AgentSnapshot) => void;
  onError: (error: AgentErrorPayload) => void;
}

export async function streamAgentEndpoint(
  url: string,
  body: unknown,
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  let response: Response;

  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return;
    }
    handlers.onError({
      code: "NETWORK_ERROR",
      message:
        "Unable to reach the CreativeFlow AI server. Verify the backend is running and check your network connection.",
    });
    return;
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!response.ok || contentType.includes("application/json")) {
    try {
      const payload = (await response.json()) as { error?: AgentErrorPayload };
      handlers.onError(
        payload.error ?? {
          code: "HTTP_ERROR",
          message: `Request failed with status ${response.status}.`,
          status: response.status,
        },
      );
    } catch {
      handlers.onError({
        code: "HTTP_ERROR",
        message: `Request failed with status ${response.status}.`,
        status: response.status,
      });
    }
    return;
  }

  if (!response.body) {
    handlers.onError({
      code: "EMPTY_STREAM",
      message: "Server opened an empty stream response.",
    });
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let receivedDoneOrError = false;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
      let boundary = buffer.indexOf("\n\n");

      while (boundary !== -1) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        boundary = buffer.indexOf("\n\n");

        if (!frame.trim()) continue;

        let eventName = "message";
        const dataLines: string[] = [];

        for (const line of frame.split("\n")) {
          if (line.startsWith("event:")) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            dataLines.push(line.slice(5).trim());
          }
        }

        if (dataLines.length === 0) continue;
        const rawData = dataLines.join("\n");

        try {
          const parsed = JSON.parse(rawData);
          if (eventName === "snapshot") {
            handlers.onSnapshot(parsed as AgentSnapshot);
          } else if (eventName === "done") {
            receivedDoneOrError = true;
            handlers.onDone(parsed as AgentSnapshot);
          } else if (eventName === "error") {
            receivedDoneOrError = true;
            handlers.onError(parsed as AgentErrorPayload);
          }
        } catch {
          // Ignore malformed keepalive chunks safely
        }
      }
    }

    if (!receivedDoneOrError && !signal?.aborted) {
      handlers.onError({
        code: "STREAM_INTERRUPTED",
        message: "Connection closed before the agent finished responding.",
      });
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return;
    }
    handlers.onError({
      code: "NETWORK_ERROR",
      message: "Stream interrupted due to a network error.",
    });
  } finally {
    reader.releaseLock();
  }
}
