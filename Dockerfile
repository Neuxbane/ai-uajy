FROM node:22-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm install

# Copy source files
COPY . .

# Build for production
RUN npm run build

# Expose container port
EXPOSE 3000

# Serve production build with Express server and Gemini Live proxy
CMD ["npm", "start"]
