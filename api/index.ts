import { handleApi } from '../server/handler.ts';

export default handleApi;

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '4mb',
    },
  },
};
