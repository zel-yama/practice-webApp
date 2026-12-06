export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

function getErrorMessage(data: unknown, fallback: string): string {
  if (!data || typeof data !== "object" || !("detail" in data)) {
    return fallback;
  }

  const detail = (data as { detail: unknown }).detail;

  if (typeof detail === "string") {
    return detail;
  }

  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0];
    if (first && typeof first === "object" && "msg" in first) {
      return String((first as { msg: unknown }).msg).replace(/^Value error,\s*/i, "");
    }
  }

  return fallback;
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });

  if (!response.ok) {
    const fallback = `Request failed (${response.status})`;
    let message = fallback;

    try {
      const errorData = await response.json();
      message = getErrorMessage(errorData, fallback);
    } catch {
      // Keep fallback message when response body is not JSON.
    }

    throw new Error(message);
  }

  return response.json() as Promise<T>;
}
