import { createContext } from "react";
import type { IntastellarUser } from "@intastellar/signin-sdk-react";

export type IntastellarAuthContextValue = {
  /**
   * `false` on the server until the client has committed; then follows the active branch.
   */
  authReady: boolean;
  configured: boolean;
  isLoading: boolean;
  /**
   * Signed in to **this portal** (signed `inta_portal_session` + root loader), not merely
   * the Intastellar SDK session (which can be true before the account picker completes).
   */
  isSignedIn: boolean;
  users: IntastellarUser[];
  error: string | null;
  signin: (email?: string) => Promise<void>;
  /**
   * Intastellar sign-in that links the result onto the portal account already signed in
   * (e.g. GitHub-only) instead of switching accounts.
   */
  connectIntastellar: () => Promise<void>;
  /** Error code from the last `connectIntastellar` link (`intastellar_taken`, `already_linked`, `verify_failed`, …). */
  connectError: string | null;
  logout: () => void | Promise<void>;
};

const noopAsync = async () => {};
const noop = () => {};

/** Default context — used before the provider mounts or if the consumer is outside the tree. */
export const SSO_BOOTSTRAPPING_AUTH: IntastellarAuthContextValue = {
  authReady: false,
  configured: false,
  isLoading: false,
  isSignedIn: false,
  users: [],
  error: null,
  signin: noopAsync,
  connectIntastellar: noopAsync,
  connectError: null,
  logout: noop,
};

export const DEFAULT_UNCONFIGURED_AUTH: IntastellarAuthContextValue = {
  authReady: true,
  configured: false,
  isLoading: false,
  isSignedIn: false,
  users: [],
  error: null,
  signin: noopAsync,
  connectIntastellar: noopAsync,
  connectError: null,
  logout: noop,
};

export const IntastellarAuthContext =
  createContext<IntastellarAuthContextValue>(SSO_BOOTSTRAPPING_AUTH);
