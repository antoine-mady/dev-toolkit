import { createCommitlintConfig } from './.dev-toolkit/presets/commitlint.mjs';

export default createCommitlintConfig({
  scopes: ['repo'], // closed scope list owned by this project
});
