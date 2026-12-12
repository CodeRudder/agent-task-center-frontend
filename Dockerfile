# Build stage
FROM node:20-alpine as build

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm install --legacy-peer-deps

# Copy source code
COPY . .

# Build the application
RUN npm run build

# Production stage
FROM nginx:alpine

# Copy built files from build stage
COPY --from=build /app/dist /usr/share/nginx/html

# nginx配置模板化 (v1.0.10事故根治): upstream经BACKEND_UPSTREAM注入
# - 构建期: --build-arg BACKEND_UPSTREAM=agent-task-backend-prod (PROD变体)
# - 运行期: docker run -e BACKEND_UPSTREAM=... (官方envsubst机制, /etc/nginx/templates)
# - 默认值改空(v1.0.19终裁629b9d08裁决6): 根治"默认值恰好命中"侥幸——未显式注入即空值→
#   nginx启动emerg fail-fast, 禁静默错路由; compose显式注入=唯一事实源
ARG BACKEND_UPSTREAM=
ENV BACKEND_UPSTREAM=${BACKEND_UPSTREAM}
COPY nginx.conf.template /etc/nginx/templates/default.conf.template

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
