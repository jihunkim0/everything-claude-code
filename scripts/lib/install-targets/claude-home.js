const { createInstallTargetAdapter } = require('./helpers');

module.exports = createInstallTargetAdapter({
  id: 'claude-home',
  target: 'claude',
  kind: 'home',
  rootSegments: ['.jk'],
  installStatePathSegments: ['ecc', 'install-state.json'],
  nativeRootRelativePath: '.jk-plugin',
});
