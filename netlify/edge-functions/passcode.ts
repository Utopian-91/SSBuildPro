import { handleRequest } from "../lib/gate.js";

declare const Netlify: {
  env: {
    get(name: string): string | undefined;
  };
};

interface EdgeContext {
  next: () => Promise<Response> | Response;
}

export default async function passcode(request: Request, context: EdgeContext): Promise<Response> {
  return handleRequest(request, {
    getPasscode: () => Netlify.env.get("SSBP_PASSCODE"),
    next: () => context.next(),
  });
}

export const config = { path: "/*" };
