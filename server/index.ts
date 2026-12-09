import { createApp } from './app.js';

const port = Number(process.env.PORT || 3001);

const app = await createApp();
app.listen(port, () => {
  console.log(`boop api listening on http://127.0.0.1:${port}`);
});
