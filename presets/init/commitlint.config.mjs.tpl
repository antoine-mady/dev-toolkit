import { createCommitlintConfig } from '{{PRESETS_REF}}/commitlint.mjs'

export default createCommitlintConfig({
  scopes: ['repo', 'deps'], // closed scope list owned by this project
})
