import { createAgent, registerTools } from "@ui-sdk/react/agent";

// Development only: main.tsx doesn't load this file in production builds.
// Lets an agent read the page's controls and use them. Steps on a control with
// data-agent-confirm wait for the person. This is the browser's own prompt
// because an agent can't press its buttons, as it could in a dialog of ours.
const agent = createAgent({
  allow: ({ confirm }) =>
    !confirm ||
    window.confirm(`Yapay zekâ yardımcısı onayınızı istiyor:\n\n${confirm}`),
});

/** Offers the bridge to an agent built into the browser, where there is one. */
export function connectBrowserAgent() {
  // The bridge has already asked the person by the time this one runs.
  return registerTools(agent, { allow: () => true });
}
