export type CasioErrorKind =
  | 'Math ERROR'
  | 'Syntax ERROR'
  | 'Argument ERROR'
  | 'Variable ERROR'
  | "Can't Solve";

export class CasioError extends Error {
  readonly kind: CasioErrorKind;
  readonly detail?: string;
  readonly position?: number;

  constructor(kind: CasioErrorKind, detail?: string, position?: number) {
    super(detail ? `${kind}: ${detail}` : kind);
    this.name = 'CasioError';
    this.kind = kind;
    this.detail = detail;
    this.position = position;
  }
}

export function isCasioError(err: unknown): err is CasioError {
  return err instanceof CasioError;
}
