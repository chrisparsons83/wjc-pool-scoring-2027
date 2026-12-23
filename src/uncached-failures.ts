import { isNotFound } from "@tanstack/react-router";
import { createMiddleware } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";

/**
 * For every server function. Start answers a call that threw with a 200 carrying the error, which
 * the server entry would send out cacheable, so one bad moment would be served to everyone.
 */
export const uncachedFailures = createMiddleware({ type: "function" }).server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    // Not found is an answer rather than a failure.
    if (!isNotFound(error)) setResponseStatus(500);
    throw error;
  }
});
