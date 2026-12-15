FROM node:22-alpine AS build
WORKDIR /app
COPY package.json server.js cycles.js ./
COPY scripts/build.js ./scripts/build.js
COPY public/ ./public/
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node blender/textures/4k/ ./blender/textures/4k/
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
