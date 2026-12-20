// What a job of the email queue carries. `params` can hold a verification code: it is never logged.
export interface EmailJobData {
  version: number;
  to: string;
  params: Record<string, string | number>;
  // Epoch milliseconds after which the email is no longer worth sending (e.g. its code expired).
  expiresAt?: number;
}
