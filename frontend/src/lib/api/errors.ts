import { z } from "zod";

/** RFC 9457 problem body returned by every backend error (docs/adr/0009). */
export const problemSchema = z.object({
  type: z.string().optional(),
  title: z.string(),
  status: z.number(),
  code: z.string(),
  detail: z.string().optional(),
  errors: z
    .array(
      z.object({
        location: z.array(z.union([z.string(), z.number()])),
        message: z.string(),
        type: z.string(),
      }),
    )
    .optional(),
});

export type Problem = z.infer<typeof problemSchema>;
export type FieldError = NonNullable<Problem["errors"]>[number];

/**
 * Why a request failed:
 * - `http`: the backend answered with an error status.
 * - `network`: the backend could not be reached at all.
 * - `invalid_response`: it answered, but not with the shape this client expects.
 */
export type ApiErrorKind = "http" | "network" | "invalid_response";

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  /** HTTP status, or 0 when no response arrived. */
  readonly status: number;
  /** Machine-readable code from the problem body, e.g. `not_found`. */
  readonly code: string;
  readonly fieldErrors: FieldError[];

  constructor(options: {
    kind: ApiErrorKind;
    message: string;
    status?: number;
    code?: string;
    fieldErrors?: FieldError[];
    cause?: unknown;
  }) {
    super(options.message, { cause: options.cause });
    this.name = "ApiError";
    this.kind = options.kind;
    this.status = options.status ?? 0;
    this.code = options.code ?? options.kind;
    this.fieldErrors = options.fieldErrors ?? [];
  }
}
