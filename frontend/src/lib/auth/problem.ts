/**
 * RFC 9457 problem responses from the Next.js server (docs/adr/0009), in the
 * same shape as the backend's, so `ApiError` reads both the same way.
 */
const TITLES: Record<number, string> = {
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  502: "Bad Gateway",
  503: "Service Unavailable",
};

export function problemResponse(status: number, code: string, detail: string): Response {
  return Response.json(
    { type: "about:blank", title: TITLES[status] ?? "Error", status, code, detail },
    {
      status,
      headers: { "Content-Type": "application/problem+json", "Cache-Control": "no-store" },
    },
  );
}
