// Whether answers from here can arrive at all, and what to say about what has to be answered elsewhere.
let isConnected = true;

export const setConnected = (value) => { isConnected = value; };
export const onlyInClaude = (what) => (isConnected ? `${what} can only be answered in the Claude app.`
  : 'To answer from here, run "npm run connect" in the terminal. Until then, answer in the Claude app.');
