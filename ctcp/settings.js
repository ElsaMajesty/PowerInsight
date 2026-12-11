const path = require('node:path');

module.exports = {
  uiHost: '0.0.0.0',
  uiPort: 1880,
  editorTheme: {
    page: {
      scripts: [path.join(__dirname, 'editor-english.js')],
    },
  },
};
