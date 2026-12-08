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
EXPOSE 5173

# Serve production build with preview server and API middlewares
CMD ["npm", "run", "preview", "--", "--host", "0.0.0.0", "--port", "5173"]
