# Build from the web/ folder:
#   docker build -f src/server/Dockerfile -t mizizi-server .
# Only src/server is sent to Docker (see Dockerfile.dockerignore); the web app never enters the image.
FROM node:22-alpine AS build
WORKDIR /srv
COPY src/server/package.json ./
RUN npm install --no-package-lock --no-audit --no-fund
COPY src/server/tsconfig.json src/server/tsconfig.build.json ./
COPY src/server/src ./src
RUN npx tsc -p tsconfig.build.json

FROM node:22-alpine
WORKDIR /srv
ENV NODE_ENV=production
COPY src/server/package.json ./
RUN npm install --omit=dev --no-package-lock --no-audit --no-fund
COPY --from=build /srv/dist ./dist
USER node
EXPOSE 4010
CMD ["node", "dist/index.js"]
