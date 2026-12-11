import { handleRequest } from "../lib/gate.js";

declare const Netlify: {
  env: {
    get(name: string): string | undefined;
  };
};

interface EdgeContext {
  next: (rewritten?: Request) => Promise<Response> | Response;
}

export default async function passcode(request: Request, context: EdgeContext): Promise<Response> {
  return handleRequest(request, {
    getUsersRaw: () => Netlify.env.get("SSBP_USERS"),
    getCookieKey: () => Netlify.env.get("SSBP_COOKIE_KEY"),
    clientIp: request.headers.get("x-nf-client-connection-ip")
      || request.headers.get("x-forwarded-for")
      || "",
    next: (rewritten) => context.next(rewritten),
  });
}

export const config = { path: "/*" };
