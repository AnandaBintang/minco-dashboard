FROM node:24-slim AS build
WORKDIR /app
RUN npm install -g pnpm@12.6.0
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN NEXT_TELEMETRY_DISABLED=1 node_modules/.bin/next build

# The same user id as the chatbot image, which owns the database it reads.
FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=build /app ./
RUN mkdir -p .next/cache && chown -R 65532:65532 .next/cache
USER 65532:65532
EXPOSE 8081
CMD ["node_modules/.bin/next", "start", "-H", "0.0.0.0", "-p", "8081"]
