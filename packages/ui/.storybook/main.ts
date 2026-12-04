import tailwindcss from "@tailwindcss/vite";
import type { StorybookConfig } from "@storybook/vue3-vite";

/**
 * Storybook owns the review of this package.
 *
 * `controls` and `actions` are core features in Storybook 9+ (the separate
 * addon packages stopped there), so only `docs` and `a11y` are listed as
 * addons — the a11y panel is what catches dark-mode contrast regressions.
 * Autodocs is enabled per story through the `autodocs` tag.
 */
const config: StorybookConfig = {
  framework: {
    name: "@storybook/vue3-vite",
    options: {},
  },
  stories: ["../src/**/*.stories.@(ts|mdx)"],
  addons: ["@storybook/addon-docs", "@storybook/addon-a11y"],
  async viteFinal(config) {
    config.plugins = [...(config.plugins ?? []), tailwindcss()];
    return config;
  },
};

export default config;
