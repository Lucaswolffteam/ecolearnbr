const security = require('eslint-plugin-security');
module.exports = [{ files: ['src/**/*.js'], languageOptions: { ecmaVersion: 2022, sourceType: 'commonjs' }, ...security.configs.recommended }];
