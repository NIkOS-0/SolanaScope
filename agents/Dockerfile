FROM node:22-slim

WORKDIR /app

# tsx (the runtime) is a devDependency, so install dev deps at build time.
COPY package.json package-lock.json .npmrc ./
RUN npm ci --include=dev

COPY tsconfig.json ./
COPY src ./src

ENV NODE_ENV=production
EXPOSE 8787

CMD ["npm", "start"]
