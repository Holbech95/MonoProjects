import type { Preview } from "@storybook/vue3-vite";
import { addons } from "storybook/preview-api";

import "../src/styles/preview.css";

const MODES = ["light", "dark", "system"] as const;
const PALETTES = ["default", "sand"] as const;

/**
 * Two independent axes, the same two the app puts on `<html>`:
 * `data-mode` (light | dark | system) and `data-palette` (a token set).
 *
 * The attributes land on the real document root, so a story is one toolbar
 * click away from every other palette × mode pair — and no reload is needed,
 * because the tokens hang off the attributes rather than off a stylesheet.
 */
function applyGlobals(globals: unknown): void {
  const root = document.documentElement;
  const values = (globals ?? {}) as Record<string, unknown>;
  const mode = MODES.find((candidate) => candidate === String(values.mode)) ?? "light";
  const palette = PALETTES.find((candidate) => candidate === String(values.palette)) ?? "default";

  root.dataset.mode = mode;
  root.dataset.palette = palette;
}

// Subscribed at module scope, not inside a decorator: a decorator's setup runs
// once per story render, and the toolbar updates globals without re-rendering
// it. The channel outlives every story, which is exactly the lifetime we want.
addons.getChannel().on("globalsUpdated", (payload: { globals?: unknown }) => {
  applyGlobals(payload?.globals);
});

const preview: Preview = {
  parameters: {
    controls: { expanded: true },
    backgrounds: { disable: true },
    layout: "fullscreen",
  },
  globalTypes: {
    mode: {
      description: "Light, dark or follow the OS",
      toolbar: {
        title: "Mode",
        icon: "mirror",
        items: [
          { value: "light", title: "Light", icon: "sun" },
          { value: "dark", title: "Dark", icon: "moon" },
          { value: "system", title: "System", icon: "browser" },
        ],
        dynamicTitle: true,
      },
    },
    palette: {
      description: "Token set applied to the preview root",
      toolbar: {
        title: "Palette",
        icon: "paintbrush",
        items: [
          { value: "default", title: "Default" },
          { value: "sand", title: "Sand" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {
    mode: "light",
    palette: "default",
  },
  decorators: [
    (story, context) => {
      applyGlobals(context.globals);

      return {
        components: { story },
        template: `<div class="min-h-screen bg-[var(--ui-bg)] px-6 py-8 text-[var(--ui-fg)]"><story /></div>`,
      };
    },
  ],
};

export default preview;
