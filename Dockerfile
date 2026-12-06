FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
COPY prisma ./prisma
COPY prisma7.config.ts ./prisma7.config.ts
RUN npm ci --omit=dev --ignore-scripts && npx prisma generate

COPY src ./src
RUN mkdir -p /app/uploads/portadas

EXPOSE 4001

CMD ["node", "src/server.js"]