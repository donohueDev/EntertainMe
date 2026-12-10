import axios from 'axios';
import { ZodType } from 'zod';

/**
 * Axios for calling other companies' APIs. Limits how long and how large a
 * response can be, and replaces axios errors with plain ones: an axios error
 * carries the whole request, so logging it would leak API keys and secrets.
 */
export const http = axios.create({
  timeout: 10_000,
  maxContentLength: 10 * 1024 * 1024,
  maxRedirects: 3,
});

export class ExternalApiError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'ExternalApiError';
  }
}

http.interceptors.response.use(undefined, (error) => {
  let host = 'external API';
  try {
    host = new URL(error.config?.url).hostname;
  } catch {
    // Keep the generic name.
  }
  const status: number | undefined = error.response?.status;
  throw new ExternalApiError(`${host} request failed: ${status ? `HTTP ${status}` : error.code ?? 'network error'}`, status);
});

/** Checks an external response before we use it. */
export const parseResponse = <T>(schema: ZodType<T>, data: unknown, source: string): T => {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new ExternalApiError(`Unexpected response from ${source}: ${issue?.path.join('.')} ${issue?.message}`);
  }
  return result.data;
};
