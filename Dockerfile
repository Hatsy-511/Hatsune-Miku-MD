FROM node:22-bookworm-slim

WORKDIR /app

COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev; else npm install --omit=dev; fi \
    && npm cache clean --force

COPY --chown=node:node . .
RUN mkdir -p json sessions tmp && chown -R node:node json sessions tmp

USER node
CMD ["node", "index.js"]
