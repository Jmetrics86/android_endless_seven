import { createGamesRequestHandler } from '../server/gameRecords.js';

const handleRequest = createGamesRequestHandler();

export default {
  async fetch(request: Request): Promise<Response> {
    return handleRequest(request);
  },
};
