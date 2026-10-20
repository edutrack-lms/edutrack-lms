// Both `node backend/index.js` and `cd backend && npm start` use this private
// file. Variables supplied by the shell/CI take priority over backend/.env.
require('dotenv').config({ path: require('node:path').join(__dirname, '../.env'), quiet: true });
