import worker from "./src/index.ts";

export default {
  fetch(request) {
    return worker.fetch(request, {
      APP_ORIGIN: "https://roman15122022.github.io",
      GEMINI_API_KEY: process.env.GEMINI_API_KEY,
      ASSISTANT_PASSWORD: process.env.ASSISTANT_PASSWORD,
    });
  },
};
