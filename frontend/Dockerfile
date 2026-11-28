# Development image for the entertainME React frontend.
# Used by docker-compose.yml; source code is bind-mounted over /app so edits
# hot-reload without rebuilding. Rebuild only when dependencies change.
FROM node:20

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

EXPOSE 3000

CMD ["npm", "start"]
