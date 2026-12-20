// Tracing and error reporting are off unless configured (docs/adr/0006). Defaults for the optional variables.
export const OTEL_SERVICE_NAME_DEFAULT = 'base-nestjs-ts';
// Share of new traces that are recorded; a request that arrives with a sampled parent keeps the parent's decision.
export const OTEL_SAMPLE_RATIO_DEFAULT = 0.1;
export const OTEL_SAMPLE_RATIO_LOCAL = 1;
